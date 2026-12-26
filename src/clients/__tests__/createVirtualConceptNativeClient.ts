import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { MIMEType } from "@avandar/utils";
import { expect, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { dropDuckDbTableViewAndFile } from "@/clients/DuckDbClient/duckDbTableIntrospection";
import { createQueryResult } from "@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot.fixtures";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient";
import type {
  DuckDbClientOperations,
  RawQueryOptions,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import type { DuckDBConnection } from "@duckdb/node-api";

type NativeContext = { connection: DuckDBConnection; directory: string };

function _makeParquetExporter({
  connection,
  directory,
}: Readonly<NativeContext>) {
  return async (rawSql: string): Promise<Blob> => {
    const path = join(directory, `${uuid()}.parquet`);
    await connection.run(`COPY (${rawSql}) TO '${path}' (FORMAT PARQUET)`);
    return new Blob([new Uint8Array(await readFile(path))], {
      type: MIMEType.APPLICATION_PARQUET,
    });
  };
}

function _makeQueryRunner({
  connection,
  registeredFiles,
  parquet,
}: Readonly<{
  connection: DuckDBConnection;
  registeredFiles: ReadonlyMap<string, string>;
  parquet: ReturnType<typeof _makeParquetExporter>;
}>) {
  return async (rawSql: string, options?: RawQueryOptions) => {
    const sql = Object.entries(options?.params ?? {})
      .reduce((query, [key, value]) => {
        return query.replaceAll(`$${key}$`, String(value ?? ""));
      }, rawSql)
      .replace(/read_parquet\("([^"]+)"/g, (match, name: string) => {
        return registeredFiles.has(name)
          ? `read_parquet('${registeredFiles.get(name)}'`
          : match;
      });
    if (options?.returnType === "parquet") {
      return await parquet(sql);
    }
    const rows = (await connection.runAndReadAll(sql)).getRowObjects();
    return createQueryResult(
      rows.map((row): UnknownRow => {
        return Object.fromEntries(
          Object.entries(row).map(([name, value]) => {
            return [name, typeof value === "bigint" ? Number(value) : value];
          }),
        );
      }),
    );
  };
}

function _makeFileRegistry({
  directory,
  registeredFiles,
}: Readonly<{ directory: string; registeredFiles: Map<string, string> }>) {
  return {
    registerFileHandle: async (name: string, blob: Blob) => {
      const path = join(directory, `${uuid()}.parquet`);
      await writeFile(path, new Uint8Array(await blob.arrayBuffer()));
      registeredFiles.set(name, path);
    },
    dropFile: async (name: string) => {
      registeredFiles.delete(name);
    },
  };
}

async function _hasRelation({
  connection,
  name,
  tableType,
}: Readonly<{
  connection: DuckDBConnection;
  name: string;
  tableType: "VIEW" | "BASE TABLE";
}>): Promise<boolean> {
  return (
    (
      await connection.runAndReadAll(
        `SELECT table_name FROM information_schema.tables WHERE table_name = '${name}' AND table_type = '${tableType}'`,
      )
    ).getRowObjects().length > 0
  );
}

function _makeRelationRemover({
  connection,
  getClient,
}: Readonly<{
  connection: DuckDBConnection;
  getClient: () => DuckDbClientOperations;
}>) {
  return async ({
    tableOrViewName,
    datasetDuckDbLease,
  }: {
    tableOrViewName: string;
    datasetDuckDbLease: DatasetDuckDbLease;
  }) => {
    expect(datasetDuckDbLease.datasetIds.has(tableOrViewName)).toBe(true);
    await dropDuckDbTableViewAndFile({
      client: getClient(),
      tableOrViewName,
      datasetDuckDbLease,
      hasView: async (name) => {
        return await _hasRelation({ connection, name, tableType: "VIEW" });
      },
      hasTable: async (name) => {
        return await _hasRelation({
          connection,
          name,
          tableType: "BASE TABLE",
        });
      },
    });
  };
}

/** Native DuckDB transport used by the virtual concept cache tests. */
export function createVirtualConceptNativeClient(
  options: Readonly<NativeContext>,
): {
  client: DuckDbClientOperations;
  parquet: ReturnType<typeof _makeParquetExporter>;
  nativeQuery: ReturnType<typeof _makeQueryRunner>;
} {
  const { connection, directory } = options;
  const registeredFiles = new Map<string, string>();
  const parquet = _makeParquetExporter(options);
  const nativeQuery = _makeQueryRunner({
    connection,
    registeredFiles,
    parquet,
  });
  const client: DuckDbClientOperations =
    createPartialDoubleForTest<DuckDbClientOperations>({
      getDb: async () => {
        return _makeFileRegistry({ directory, registeredFiles });
      },
      connect: async () => {
        return {
          query: async (sql: string) => {
            await connection.run(sql);
          },
        };
      },
      closeConnection: vi.fn(async () => {}),
      runRawQuery: nativeQuery,
      dropTableViewAndFile: _makeRelationRemover({
        connection,
        getClient: (): DuckDbClientOperations => {
          return client;
        },
      }),
    });
  return { client, parquet, nativeQuery };
}
