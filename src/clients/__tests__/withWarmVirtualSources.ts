import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect } from "vitest";
import { uuid } from "$/lib/uuid";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { loadParquetIntoDuckDb } from "@/clients/DuckDbClient/duckDbParquetLoad";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { DexieRelationCache } from "@/clients/qetl/RelationCache/DexieRelationCache/DexieRelationCache";
import { withDuckDb } from "../../../tests/integration/queries/executedDuckDb";
import { createVirtualConceptNativeClient } from "./createVirtualConceptNativeClient";
import {
  loadParquetMock,
  getTableNamesMock,
  loadCsvMock,
  runQueryMock,
  operations,
} from "./dashboardVirtualConceptCacheMocks";
import type { createMapPublicationFixture } from "./mapPublication.fixtures";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type {
  DuckDbClientOperations,
  RawQueryOptions,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import type { DuckDBConnection } from "@duckdb/node-api";

type VirtualConceptSources = {
  primary: ReturnType<typeof createMapPublicationFixture>;
  secondary: ReturnType<typeof createMapPublicationFixture>;
  virtual: ReturnType<typeof createMapPublicationFixture>;
  virtualSql: string;
  principal: string;
};

function _configureParquetReads({
  connection,
  client,
}: Readonly<{
  connection: DuckDBConnection;
  client: DuckDbClientOperations;
}>): void {
  loadParquetMock.mockImplementation(
    async (options: Parameters<typeof loadParquetIntoDuckDb>[0]) => {
      operations.push("loadVirtual");
      return await loadParquetIntoDuckDb({ ...options, client });
    },
  );
  getTableNamesMock.mockImplementation(async () => {
    return (
      await connection.runAndReadAll(
        "SELECT table_name FROM information_schema.tables",
      )
    )
      .getRowObjects()
      .map((row) => {
        return row.table_name;
      });
  });
}

async function _seedNativeSources({
  connection,
  sources,
}: Readonly<{
  connection: DuckDBConnection;
  sources: VirtualConceptSources;
}>): Promise<void> {
  const { primary, secondary } = sources;
  await connection.run(
    `CREATE TABLE "${primary.dataset.id}" AS SELECT 40::DOUBLE AS lat, -73::DOUBLE AS lon, 'A note' AS notes`,
  );
  await connection.run(
    `CREATE TABLE "ava_rows_${primary.dataset.id}" AS SELECT *, 0 AS file_row_number FROM "${primary.dataset.id}"`,
  );
  await connection.run(
    `CREATE TABLE "${secondary.dataset.id}" AS SELECT 40::DOUBLE AS lat, -73::DOUBLE AS lon, 'B note' AS notes`,
  );
  await connection.run(
    `CREATE TABLE "ava_rows_${secondary.dataset.id}" AS SELECT *, 0 AS file_row_number FROM "${secondary.dataset.id}"`,
  );
}

async function _warmVirtualCache({
  tier,
  parquet,
  client,
  sources,
}: Readonly<{
  tier: "queryable" | "storage";
  parquet: ReturnType<typeof createVirtualConceptNativeClient>["parquet"];
  client: DuckDbClientOperations;
  sources: VirtualConceptSources;
}>): Promise<void> {
  const { secondary, virtual, principal, virtualSql } = sources;
  const cached = await parquet(`SELECT * FROM "${secondary.dataset.id}"`);
  await DexieRelationCache.write({
    identity: {
      principal,
      relation: { kind: "dataset", id: virtual.dataset.id },
      definition: { kind: "virtual_sql", text: virtualSql },
      sourceVersion: undefined,
    },
    columns: "all",
    payload: cached,
    staleAt: undefined,
    locationSources: [{ datasetId: secondary.dataset.id, state: "unbound" }],
  });
  if (tier === "queryable") {
    await DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
      datasetIds: [virtual.dataset.id],
      operation: async (datasetDuckDbLease) => {
        await loadParquetIntoDuckDb({
          client,
          datasetDuckDbLease,
          tableName: virtual.dataset.id,
          blob: cached,
        });
      },
    });
  }
}

function _configureConceptReads({
  connection,
  directory,
  nativeQuery,
}: Readonly<{
  connection: DuckDBConnection;
  directory: string;
  nativeQuery: ReturnType<
    typeof createVirtualConceptNativeClient
  >["nativeQuery"];
}>): void {
  loadCsvMock.mockImplementation(
    async ({
      tableName,
      fileText,
      columns,
      datasetDuckDbLease,
    }: {
      tableName: string;
      fileText: string;
      columns: Array<[string, string]>;
      datasetDuckDbLease: DatasetDuckDbLease;
    }) => {
      expect(datasetDuckDbLease.datasetIds.has(tableName)).toBe(true);
      operations.push("loadSpine");
      const path = join(directory, `${uuid()}.csv`);
      await writeFile(path, fileText);
      const types = columns
        .map(([name, type]) => {
          return `'${name}': '${type}'`;
        })
        .join(", ");
      await connection.run(
        `CREATE OR REPLACE TABLE "${tableName}" AS SELECT * FROM read_csv('${path}', header=true, columns={${types}})`,
      );
    },
  );
  runQueryMock.mockImplementation(
    async (rawSql: string, options?: RawQueryOptions) => {
      operations.push(rawSql.startsWith("CREATE") ? "createConcept" : "query");
      return await nativeQuery(rawSql, options);
    },
  );
}

function _rememberQueryableSources({
  tier,
  sources,
}: Readonly<{
  tier: "queryable" | "storage";
  sources: VirtualConceptSources;
}>): void {
  const { primary, secondary, virtual } = sources;
  [
    primary.dataset.id,
    secondary.dataset.id,
    ...(tier === "queryable" ? [virtual.dataset.id] : []),
  ].forEach((datasetId) => {
    QueryableRelationColumns.remember({
      datasetId,
      columns: "all",
      staleAt: undefined,
      virtualSources:
        datasetId === virtual.dataset.id
          ? [{ datasetId: secondary.dataset.id, state: "unbound" }]
          : undefined,
    });
  });
}

/** Runs cache assertions with native sources and a warm virtual relation. */
export async function withWarmVirtualSources({
  tier,
  run,
  sources,
}: Readonly<{
  tier: "queryable" | "storage";
  run: () => Promise<void>;
  sources: VirtualConceptSources;
}>): Promise<void> {
  const directory = await mkdtemp(join(tmpdir(), "virtual-concept-cache-"));
  try {
    await withDuckDb(async (connection) => {
      const { client, parquet, nativeQuery } = createVirtualConceptNativeClient(
        { connection, directory },
      );
      _configureParquetReads({ connection, client });
      await _seedNativeSources({ connection, sources });
      await _warmVirtualCache({ tier, parquet, client, sources });
      _configureConceptReads({ connection, directory, nativeQuery });
      _rememberQueryableSources({ tier, sources });
      await run();
      expect(client.closeConnection).toHaveBeenCalledTimes(
        tier === "queryable"
          ? loadParquetMock.mock.calls.length + 1
          : loadParquetMock.mock.calls.length,
      );
    });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
