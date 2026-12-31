/** Native DuckDB warm-cache helpers for virtual chart cache tests. */
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { where } from "@avandar/utils";
import { expect } from "vitest";
import { uuid } from "$/lib/uuid";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { loadParquetIntoDuckDb } from "@/clients/DuckDbClient/duckDbParquetLoad";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { DexieRelationCache } from "@/clients/qetl/RelationCache/DexieRelationCache/DexieRelationCache";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { withDuckDb } from "../../../tests/integration/queries/executedDuckDb";
import { createVirtualConceptNativeClient } from "./createVirtualConceptNativeClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { RawQueryOptions } from "@/clients/DuckDbClient/duckDbClientOperations";
import type { DuckDBConnection } from "@duckdb/node-api";
import type { Mock } from "vitest";

/** Connection and temp directory passed into warm-native test callbacks. */
export type WarmNativeRun = {
  connection: DuckDBConnection;
  directory: string;
};

type WarmNativeMocks = {
  loadParquet: Mock;
  tables: Mock;
  query: Mock;
  loadCsv: Mock;
  dropTableViewAndFile: Mock;
  uploadDataset: Mock;
};

type WarmNativeOptions = {
  tier: "queryable" | "storage";
  primaryDatasetId: Dataset.Id;
  secondaryDatasetId: Dataset.Id;
  intermediateDatasetId: Dataset.Id;
  principal: string;
  sqlById: ReadonlyMap<Dataset.Id, string>;
  mocks: WarmNativeMocks;
  run: (native: Readonly<WarmNativeRun>) => Promise<void>;
};

async function _seedWarmNativeTables({
  connection,
  datasetIds,
}: Readonly<{
  connection: DuckDBConnection;
  datasetIds: readonly [Dataset.Id, Dataset.Id];
}>): Promise<void> {
  await Promise.all(
    datasetIds.map(async (datasetId, index) => {
      await connection.run(
        `CREATE TABLE "${datasetId}" AS SELECT 40::DOUBLE AS lat, -73::DOUBLE AS lon, '${index === 0 ? "A" : "B"} note' AS notes`,
      );
      await connection.run(
        `CREATE TABLE "ava_rows_${datasetId}" AS SELECT *, 0 AS file_row_number FROM "${datasetId}"`,
      );
      QueryableRelationColumns.remember({
        datasetId,
        columns: "all",
        staleAt: undefined,
      });
    }),
  );
}

type SeedWarmIntermediateCacheOptions = {
  tier: "queryable" | "storage";
  client: ReturnType<typeof createVirtualConceptNativeClient>["client"];
  parquet: ReturnType<typeof createVirtualConceptNativeClient>["parquet"];
  secondaryDatasetId: Dataset.Id;
  intermediateDatasetId: Dataset.Id;
  principal: string;
  sqlById: ReadonlyMap<Dataset.Id, string>;
};

async function _seedWarmIntermediateCache({
  tier,
  client,
  parquet,
  secondaryDatasetId,
  intermediateDatasetId,
  principal,
  sqlById,
}: Readonly<SeedWarmIntermediateCacheOptions>): Promise<void> {
  const staleRows = await parquet(`SELECT * FROM "${secondaryDatasetId}"`);
  await DexieRelationCache.write({
    identity: {
      principal,
      relation: { kind: "dataset", id: intermediateDatasetId },
      definition: {
        kind: "virtual_sql",
        text: sqlById.get(intermediateDatasetId)!,
      },
      sourceVersion: undefined,
    },
    columns: "all",
    payload: staleRows,
    staleAt: undefined,
  });
  if (tier === "queryable") {
    await DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
      datasetIds: [intermediateDatasetId],
      operation: async (datasetDuckDbLease) => {
        await loadParquetIntoDuckDb({
          client,
          datasetDuckDbLease,
          tableName: intermediateDatasetId,
          blob: staleRows,
        });
      },
    });
    QueryableRelationColumns.remember({
      datasetId: intermediateDatasetId,
      columns: "all",
      staleAt: undefined,
    });
  }
}

type WireWarmNativeMocksOptions = {
  connection: DuckDBConnection;
  directory: string;
  client: ReturnType<typeof createVirtualConceptNativeClient>["client"];
  nativeQuery: ReturnType<
    typeof createVirtualConceptNativeClient
  >["nativeQuery"];
  mocks: WarmNativeMocks;
};

function _wireLoadCsvMock({
  connection,
  directory,
  loadCsv,
}: Readonly<{
  connection: DuckDBConnection;
  directory: string;
  loadCsv: Mock;
}>): void {
  loadCsv.mockImplementation(
    async ({
      tableName,
      fileText,
      columns,
    }: {
      tableName: string;
      fileText: string;
      columns: Array<[string, string]>;
    }) => {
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
}

/** Takes the dataset's lease when the caller has none, as the real client. */
function _wireDropMock({
  client,
  dropTableViewAndFile,
}: Readonly<{
  client: ReturnType<typeof createVirtualConceptNativeClient>["client"];
  dropTableViewAndFile: Mock;
}>): void {
  dropTableViewAndFile.mockImplementation(
    async ({ tableOrViewName }: { tableOrViewName: string }) => {
      await DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
        datasetIds: [tableOrViewName],
        operation: async (datasetDuckDbLease) => {
          await client.dropTableViewAndFile({
            tableOrViewName,
            datasetDuckDbLease,
          });
        },
      });
    },
  );
}

function _wireWarmNativeMocks({
  connection,
  directory,
  client,
  nativeQuery,
  mocks,
}: Readonly<WireWarmNativeMocksOptions>): void {
  mocks.loadParquet.mockImplementation(
    async (options: Parameters<typeof loadParquetIntoDuckDb>[0]) => {
      return await loadParquetIntoDuckDb({ ...options, client });
    },
  );
  _wireDropMock({ client, dropTableViewAndFile: mocks.dropTableViewAndFile });
  mocks.tables.mockImplementation(async () => {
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
  mocks.query.mockImplementation(
    async (rawSql: string, options?: RawQueryOptions) => {
      return await nativeQuery(rawSql, options);
    },
  );
  _wireLoadCsvMock({ connection, directory, loadCsv: mocks.loadCsv });
}

/** Runs a test callback with a warm native DuckDB and Dexie cache state. */
export async function withWarmNative(
  options: Readonly<WarmNativeOptions>,
): Promise<void> {
  const directory = await mkdtemp(join(tmpdir(), "virtual-chart-cache-"));
  try {
    await withDuckDb(async (connection) => {
      const { client, parquet, nativeQuery } = createVirtualConceptNativeClient(
        { connection, directory },
      );
      await _seedWarmNativeTables({
        connection,
        datasetIds: [options.primaryDatasetId, options.secondaryDatasetId],
      });
      await _seedWarmIntermediateCache({
        tier: options.tier,
        client,
        parquet,
        secondaryDatasetId: options.secondaryDatasetId,
        intermediateDatasetId: options.intermediateDatasetId,
        principal: options.principal,
        sqlById: options.sqlById,
      });
      _wireWarmNativeMocks({
        connection,
        directory,
        client,
        nativeQuery,
        mocks: options.mocks,
      });
      await options.run({ connection, directory });
    });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

/** Reads uploaded notes from the published parquet blob for a dataset. */
export async function readUploadedNotes({
  connection,
  directory,
  datasetId,
  uploadDataset,
}: Readonly<
  WarmNativeRun & { datasetId: Dataset.Id; uploadDataset: Mock }
>): Promise<unknown[]> {
  const upload = uploadDataset.mock.calls.find(([options]) => {
    return (options as { datasetId: Dataset.Id }).datasetId === datasetId;
  });
  expect(upload).toBeDefined();
  const path = join(directory, "published.parquet");
  await writeFile(
    path,
    new Uint8Array(
      await (upload![0] as { parquetBlob: Blob }).parquetBlob.arrayBuffer(),
    ),
  );
  return (
    await connection.runAndReadAll(`SELECT notes FROM read_parquet('${path}')`)
  )
    .getRowObjects()
    .map((row) => {
      return row.notes;
    });
}

/** Populates the virtual dataset cache, updates SQL, and invalidates it. */
export async function cacheSqlThenInvalidate({
  id,
  nextSql,
  sqlById,
}: Readonly<{
  id: Dataset.Id;
  nextSql: string;
  sqlById: Map<Dataset.Id, string>;
}>): Promise<void> {
  const filters = where("dataset_id", "in", [id]);
  const key = VirtualDatasetClient.QueryKeys.getAll(filters);
  const oldSql = sqlById.get(id);
  await VirtualDatasetClient.withCache(AvaQueryClient)
    .withEnsureQueryData()
    .getAll(filters);
  sqlById.set(id, nextSql);
  await AvaQueryClient.invalidateQueries({
    queryKey: [VirtualDatasetClient.getClientName()],
  });
  expect(AvaQueryClient.getQueryState(key)?.isInvalidated).toBe(true);
  expect(AvaQueryClient.getQueryData(key)).toEqual([
    { datasetId: id, rawSql: oldSql },
  ]);
  expect(
    await VirtualDatasetClient.withCache(AvaQueryClient)
      .withEnsureQueryData()
      .getAll(filters),
  ).toEqual([{ datasetId: id, rawSql: oldSql }]);
}
