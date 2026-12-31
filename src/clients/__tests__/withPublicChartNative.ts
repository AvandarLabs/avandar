import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { tableFromJSON } from "apache-arrow";
import { vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { createVirtualConceptNativeClient } from "@/clients/__tests__/createVirtualConceptNativeClient";
import { virtualChartCacheMocks as mocks } from "@/clients/__tests__/dashboardVirtualChartCache.mocks";
import { primary } from "@/clients/__tests__/derivedDatasetCurrentSql.fixtures";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import { loadParquetIntoDuckDb } from "@/clients/DuckDbClient/duckDbParquetLoad";
import { runDuckDbRawQuery } from "@/clients/DuckDbClient/duckDbRawQuery/duckDbRawQuery";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { PublicDatasetParquetStorageClient } from "@/clients/storage/PublicDatasetParquetStorageClient/PublicDatasetParquetStorageClient";
import { withDuckDb } from "../../../tests/integration/queries/executedDuckDb";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  DuckDbClientOperations,
  RawQueryOptions,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import type { DuckDBConnection } from "@duckdb/node-api";

type Native = ReturnType<typeof createVirtualConceptNativeClient>;

function _wireQueries(
  options: Readonly<{ connection: DuckDBConnection; native: Native }>,
): void {
  const { connection, native } = options;
  const publicClient = createPartialDoubleForTest<DuckDbClientOperations>({
    ...native.client,
    logger: { log: vi.fn(), error: vi.fn(), warn: vi.fn() },
    connect: async () => {
      return {
        query: async (sql: string) => {
          return tableFromJSON(
            (await connection.runAndReadAll(sql)).getRowObjects(),
          );
        },
      };
    },
  });
  mocks.query.mockImplementation(
    async (sql: string, queryOptions?: RawQueryOptions) => {
      return queryOptions?.datasetTableReadMode === "public"
        ? await runDuckDbRawQuery({
            client: publicClient,
            queryString: sql,
            options: queryOptions,
          })
        : await native.nativeQuery(sql, queryOptions);
    },
  );
  mocks.tables.mockImplementation(async () => {
    return (
      await connection.runAndReadAll(
        "SELECT table_name FROM information_schema.tables",
      )
    )
      .getRowObjects()
      .map((row) => {
        return String(row.table_name);
      });
  });
}

function _wireLoads(client: DuckDbClientOperations): void {
  mocks.loadParquet.mockImplementation(
    async (params: Parameters<typeof loadParquetIntoDuckDb>[0]) => {
      return await loadParquetIntoDuckDb({ ...params, client });
    },
  );
  const runCoordinated =
    DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation;
  mocks.dropTableViewAndFile.mockImplementation(
    async (params: Parameters<typeof DuckDbClient.dropTableViewAndFile>[0]) => {
      return await runCoordinated({
        datasetIds: [params.tableOrViewName],
        lease: params.datasetDuckDbLease,
        operation: async (datasetDuckDbLease) => {
          return await client.dropTableViewAndFile({
            ...params,
            datasetDuckDbLease,
          });
        },
      });
    },
  );
  Object.assign(DuckDbClient, {
    hasTableOrView: async (name: string) => {
      return (await mocks.tables()).includes(name);
    },
  });
}

/**
 * Runs published-chart scenarios with native DuckDB transport, live rows, and
 * stored snapshot bytes for interleaved public and workspace read tests.
 */
export async function withPublicChartNative(
  options: Readonly<{
    datasetId: Dataset.Id;
    run: (native: Readonly<Native>) => Promise<void>;
  }>,
): Promise<void> {
  const directory = await mkdtemp(join(tmpdir(), "public-chart-live-"));
  try {
    await withDuckDb(async (connection) => {
      const native = createVirtualConceptNativeClient({
        connection,
        directory,
      });
      await connection.run(
        `CREATE TABLE "${primary.dataset.id}" AS SELECT 40::DOUBLE AS lat, -73::DOUBLE AS lon, 'Live note' AS notes`,
      );
      QueryableRelationColumns.remember({
        datasetId: primary.dataset.id,
        columns: "all",
        staleAt: undefined,
      });
      const published = await native.parquet(
        "SELECT 1::DOUBLE AS lat, 2::DOUBLE AS lon, 'Published note' AS notes",
      );
      _wireQueries({ connection, native });
      _wireLoads(native.client);
      Object.assign(PublicDatasetParquetStorageClient, {
        listDatasetIdsForDashboard: async () => {
          return [options.datasetId];
        },
        downloadDataset: vi.fn(async () => {
          return published;
        }),
      });
      await options.run(native);
    });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
