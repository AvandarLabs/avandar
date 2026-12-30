/**
 * Real Node DuckDB adapter wiring `loadCsvIntoDuckDb`,
 * `loadParquetIntoDuckDb`, `dropDuckDbTableViewAndFile`, and `runRawQuery` to
 * an in-memory `@duckdb/node-api` instance while capturing executed SQL.
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { MIMEType } from "@avandar/utils";
import { quoteSqlIdentifier, quoteSqlLiteral } from "@avandar/utils/sql";
import { vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { PRESERVE_LOCATION_LOOKUP_FOR_RELOAD } from "@/clients/DuckDbClient/duckDbClientOperations";
import { loadCsvIntoDuckDb } from "@/clients/DuckDbClient/duckDbCsvLoad";
import { loadParquetIntoDuckDb } from "@/clients/DuckDbClient/duckDbParquetLoad";
import { getQueryStringFromParams } from "@/clients/DuckDbClient/duckDbSqlText";
import { dropDuckDbTableViewAndFile } from "@/clients/DuckDbClient/duckDbTableIntrospection";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type {
  DuckDbClientOperations,
  DuckDbLoadParquetOptions,
  RawQueryOptions,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import type { DuckDbLoadCsvOptions } from "@/clients/DuckDbClient/duckDbCsvLoad";
import type { ILogger } from "@avandar/logger";
import type { DuckDBConnection } from "@duckdb/node-api";

type DropTableOptions = Readonly<{
  tableOrViewName: string;
  datasetDuckDbLease?: DatasetDuckDbLease;
  [PRESERVE_LOCATION_LOOKUP_FOR_RELOAD]?: true;
}>;

type InspectorContext = Readonly<{
  connection: DuckDBConnection;
  dir: string;
  nextTempFile: (prefix: string) => string;
}>;

type NodeOperationsOptions = Readonly<{
  connection: DuckDBConnection;
  dir: string;
  dropTableViewAndFile: PostgresNodeDuckDbHarness["dropTableViewAndFile"];
  loadParquet: PostgresNodeDuckDbHarness["loadParquet"];
  runRawQuery: PostgresNodeDuckDbHarness["runRawQuery"];
}>;

/** Live Node DuckDB harness for CSV ingest, Parquet load, and SQL capture. */
export type PostgresNodeDuckDbHarness = Readonly<{
  connection: DuckDBConnection;
  dir: string;
  executedSql: readonly string[];
  readRows: (sql: string) => Promise<Array<Record<string, unknown>>>;
  describeParquetBlob: (blob: Blob) => Promise<string[]>;
  getTableOrViewNames: () => Promise<string[]>;
  loadCsv: (options: Readonly<DuckDbLoadCsvOptions>) => Promise<unknown>;
  loadParquet: (
    options: Readonly<DuckDbLoadParquetOptions>,
  ) => Promise<unknown>;
  dropTableViewAndFile: (options: DropTableOptions) => Promise<void>;
  projectParquetBlob: (
    options: Readonly<{ columns: readonly string[]; parquetBlob: Blob }>,
  ) => Promise<Blob>;
  runRawQuery: (
    queryString: string,
    options?: RawQueryOptions,
  ) => Promise<unknown>;
  cleanup: () => void;
}>;

function _toJsValue(value: unknown): unknown {
  if (typeof value === "bigint") {
    return Number(value);
  }
  if (value === null || typeof value !== "object") {
    return value;
  }
  if ("items" in value && Array.isArray(value.items)) {
    return value.items.map(_toJsValue);
  }
  if ("entries" in value && typeof value.entries === "object") {
    return Object.fromEntries(
      Object.entries(value.entries as Record<string, unknown>).map(
        ([key, itemValue]) => {
          return [key, _toJsValue(itemValue)] as const;
        },
      ),
    );
  }
  return value;
}

async function _readDuckDbRows(
  options: Readonly<{ connection: DuckDBConnection; sql: string }>,
): Promise<Array<Record<string, unknown>>> {
  const rawRows = (
    await options.connection.runAndReadAll(options.sql)
  ).getRowObjects();
  return rawRows.map((row) => {
    return Object.fromEntries(
      Object.entries(row).map(([key, cellValue]) => {
        return [key, _toJsValue(cellValue)] as const;
      }),
    );
  });
}

async function _listRelations(
  options: Readonly<{
    connection: DuckDBConnection;
    tableType: "BASE TABLE" | "VIEW";
  }>,
): Promise<string[]> {
  const sql = [
    "SELECT table_name FROM information_schema.tables",
    `WHERE table_schema = 'main' AND table_type = '${options.tableType}'`,
  ].join(" ");
  const rows = await _readDuckDbRows({ connection: options.connection, sql });
  return rows.map((row) => {
    return String(row.table_name);
  });
}

function _createFakeAsyncDb(dir: string) {
  return {
    registerFileHandle: async (name: string, blob: Blob) => {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      writeFileSync(path.join(dir, name), bytes);
    },
    registerFileText: async (name: string, text: string) => {
      writeFileSync(path.join(dir, name), text, "utf8");
    },
    copyFileToBuffer: async (name: string) => {
      return new Uint8Array(readFileSync(path.join(dir, name)));
    },
    dropFile: async (name: string) => {
      rmSync(path.join(dir, name), { force: true });
    },
  };
}

function _createNodeOperations(
  options: NodeOperationsOptions,
): DuckDbClientOperations {
  const fakeDb = _createFakeAsyncDb(options.dir);
  const fakeConn = {
    query: async (sql: string) => {
      await options.connection.run(sql);
    },
  };
  return createPartialDoubleForTest<DuckDbClientOperations>({
    connect: async () => {
      return fakeConn;
    },
    closeConnection: async () => {},
    dropTableViewAndFile: options.dropTableViewAndFile,
    getDb: async () => {
      return fakeDb;
    },
    loadParquet: options.loadParquet,
    logger: createPartialDoubleForTest<ILogger>({
      log: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    }),
    runRawQuery: options.runRawQuery,
  });
}

async function _writeParquetBlob(
  options: Readonly<{
    connection: DuckDBConnection;
    dir: string;
    fileName: string;
    sql: string;
  }>,
): Promise<Blob> {
  const targetPath = path.join(options.dir, options.fileName);
  await options.connection.run(
    `COPY (${options.sql}) TO ${quoteSqlLiteral(targetPath)} (FORMAT PARQUET)`,
  );
  const bytes = readFileSync(targetPath);
  rmSync(targetPath, { force: true });
  return new Blob([bytes], { type: MIMEType.APPLICATION_PARQUET });
}

async function _withTempParquetPath<Result>(
  options: Readonly<{
    blob: Blob;
    dir: string;
    fileName: string;
    run: (filePath: string) => Promise<Result>;
  }>,
): Promise<Result> {
  const filePath = path.join(options.dir, options.fileName);
  writeFileSync(filePath, new Uint8Array(await options.blob.arrayBuffer()));
  try {
    return await options.run(filePath);
  } finally {
    rmSync(filePath, { force: true });
  }
}

async function _describeParquetBlob(
  options: InspectorContext & Readonly<{ blob: Blob }>,
): Promise<string[]> {
  return await _withTempParquetPath({
    blob: options.blob,
    dir: options.dir,
    fileName: options.nextTempFile("describe"),
    run: async (filePath) => {
      const quoted = quoteSqlLiteral(filePath);
      const rows = await _readDuckDbRows({
        connection: options.connection,
        sql: `DESCRIBE SELECT * FROM read_parquet(${quoted})`,
      });
      return rows.map((row) => {
        return String(row.column_name);
      });
    },
  });
}

async function _projectParquetBlob(
  options: InspectorContext &
    Readonly<{ columns: readonly string[]; parquetBlob: Blob }>,
): Promise<Blob> {
  return await _withTempParquetPath({
    blob: options.parquetBlob,
    dir: options.dir,
    fileName: options.nextTempFile("proj_in"),
    run: async (inPath) => {
      const cols = options.columns.map(quoteSqlIdentifier).join(", ");
      const quoted = quoteSqlLiteral(inPath);
      return await _writeParquetBlob({
        connection: options.connection,
        dir: options.dir,
        fileName: options.nextTempFile("proj_out"),
        sql: `SELECT ${cols} FROM read_parquet(${quoted})`,
      });
    },
  });
}

function _createDropAdapter(
  options: Readonly<{
    connection: DuckDBConnection;
    getClient: () => DuckDbClientOperations;
  }>,
): PostgresNodeDuckDbHarness["dropTableViewAndFile"] {
  const { connection, getClient } = options;
  return async (dropOptions) => {
    await dropDuckDbTableViewAndFile({
      client: getClient(),
      datasetDuckDbLease: dropOptions.datasetDuckDbLease!,
      hasTable: async (name) => {
        const names = await _listRelations({
          connection,
          tableType: "BASE TABLE",
        });
        return names.includes(name);
      },
      hasView: async (name) => {
        const names = await _listRelations({ connection, tableType: "VIEW" });
        return names.includes(name);
      },
      preserveLocationLookupForReload:
        dropOptions[PRESERVE_LOCATION_LOOKUP_FOR_RELOAD] === true,
      tableOrViewName: dropOptions.tableOrViewName,
    });
  };
}

async function _listAllRelations(
  connection: DuckDBConnection,
): Promise<string[]> {
  const [tables, views] = await Promise.all([
    _listRelations({ connection, tableType: "BASE TABLE" }),
    _listRelations({ connection, tableType: "VIEW" }),
  ]);
  return [...tables, ...views];
}

function _createTableAdapters(
  options: Readonly<{
    connection: DuckDBConnection;
    dir: string;
    runRawQuery: PostgresNodeDuckDbHarness["runRawQuery"];
  }>,
) {
  const { connection, dir, runRawQuery } = options;
  const opsRef: { current?: DuckDbClientOperations } = {};
  const dropTableViewAndFile = _createDropAdapter({
    connection,
    getClient: () => {
      return opsRef.current!;
    },
  });
  const loadParquet = (loadOpts: Readonly<DuckDbLoadParquetOptions>) => {
    return loadParquetIntoDuckDb({
      ...loadOpts,
      client: opsRef.current!,
      datasetDuckDbLease: loadOpts.datasetDuckDbLease!,
    });
  };
  opsRef.current = _createNodeOperations({
    connection,
    dir,
    dropTableViewAndFile,
    loadParquet,
    runRawQuery,
  });
  return {
    dropTableViewAndFile,
    getTableOrViewNames: () => {
      return _listAllRelations(connection);
    },
    loadCsv: (loadOpts: Readonly<DuckDbLoadCsvOptions>) => {
      return loadCsvIntoDuckDb({
        ...loadOpts,
        client: opsRef.current!,
        datasetDuckDbLease: loadOpts.datasetDuckDbLease!,
      });
    },
    loadParquet,
  };
}

function _createRunRawQueryAdapter(
  options: InspectorContext & Readonly<{ executedSql: string[] }>,
): PostgresNodeDuckDbHarness["runRawQuery"] {
  const { connection, dir, executedSql, nextTempFile } = options;
  return async (queryString, queryOptions = {}) => {
    const rawParams = queryOptions.params ?? {};
    const params =
      typeof rawParams.pqFile === "string" && !path.isAbsolute(rawParams.pqFile)
        ? { ...rawParams, pqFile: path.join(dir, rawParams.pqFile) }
        : rawParams;
    const sql = getQueryStringFromParams({ queryString, params });
    executedSql.push(sql);
    if (queryOptions.returnType === "parquet") {
      return await _writeParquetBlob({
        connection,
        dir,
        fileName: nextTempFile("export"),
        sql,
      });
    }
    return { data: await _readDuckDbRows({ connection, sql }) };
  };
}

/**
 * Creates a Node DuckDB harness backed by `connection` and a dedicated temp
 * directory, running real `loadCsvIntoDuckDb` and `loadParquetIntoDuckDb`
 * while recording every executed SQL statement.
 */
export async function createPostgresNodeDuckDbHarness(
  connection: DuckDBConnection,
): Promise<PostgresNodeDuckDbHarness> {
  const dir = mkdtempSync(path.join(tmpdir(), "ava-pg-loc-fallback-"));
  await connection.run(`SET file_search_path = ${quoteSqlLiteral(dir)}`);
  let tempCounter = 0;
  const nextTempFile = (prefix: string) => {
    tempCounter += 1;
    return `${prefix}_${tempCounter}.parquet`;
  };
  const executedSql: string[] = [];
  const ctx: InspectorContext = { connection, dir, nextTempFile };
  const runRawQuery = _createRunRawQueryAdapter({ ...ctx, executedSql });
  return {
    connection,
    dir,
    executedSql,
    readRows: (sql) => {
      return _readDuckDbRows({ connection, sql });
    },
    describeParquetBlob: (blob) => {
      return _describeParquetBlob({ ...ctx, blob });
    },
    projectParquetBlob: (params) => {
      return _projectParquetBlob({ ...ctx, ...params });
    },
    ..._createTableAdapters({ connection, dir, runRawQuery }),
    runRawQuery,
    cleanup: () => {
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
