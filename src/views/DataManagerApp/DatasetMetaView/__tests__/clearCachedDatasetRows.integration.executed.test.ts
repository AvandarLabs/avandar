/**
 * Executed Node DuckDB and IndexedDB proof that refreshing a dataset while a
 * query reads it leaves no old rows behind, in the dataset or in the ones
 * linked to it.
 */

import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  acquireMock,
  resetExecutedLocationRefreshState,
  runWithExecutedNodeDuckDb,
  virtualSourceGetAllMock,
} from "@/clients/__tests__/locationRefresh.executed.mocks";
import {
  createVirtualSourceMediator,
  QUERY_ID,
  resetVirtualSourceCatalog,
  UPLOAD_ID,
} from "@/clients/__tests__/locationRefreshVirtualSources.executed.fixtures";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { resetTrackedLocationLookupsForTest } from "@/clients/DuckDbClient/locationLookupLifecycle/locationLookupLifecycle";
import {
  LOCATED_USER_ID,
  LOCATED_WORKSPACE_ID,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { DexieRelationCache } from "@/clients/qetl/RelationCache/DexieRelationCache/DexieRelationCache";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import { clearCachedDatasetRows } from "@/views/DataManagerApp/DatasetMetaView/clearCachedDatasetRows";
import type { NodeDuckDbHarness } from "@/clients/__tests__/locationRefresh.executed.fixtures";

vi.mock("@lingui/core/macro", () => {
  return { msg: String.raw, t: String.raw };
});
vi.mock("@/utils/notifications/notify", () => {
  return {};
});
vi.mock("@/clients/crosswalks/CrosswalkDatasetClient", () => {
  return {
    CrosswalkDatasetClient: {
      getAll: async () => {
        return [];
      },
    },
  };
});

const LINKED_SQL = `SELECT * FROM "${QUERY_ID}"`;

/** Makes the source answer with rows from `city`. */
function _setSourceCity({
  harness,
  city,
}: {
  harness: NodeDuckDbHarness;
  city: string;
}): void {
  acquireMock.mockImplementation(async () => {
    return {
      parquetBlob: await harness.writeParquetBlobFromSql(
        `SELECT 1 AS row_id, '123 Main St' AS street, '${city}' AS city`,
      ),
      sourceVersion: undefined,
      maxAgeMs: undefined,
    };
  });
}

/** Makes a drop wait for the query holding the dataset, as the app's does. */
function _coordinateDrops(harness: NodeDuckDbHarness): void {
  const { dropTableViewAndFile } = harness;
  vi.spyOn(harness, "dropTableViewAndFile").mockImplementation(
    async (options) => {
      await DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
        datasetIds: [options.tableOrViewName],
        lease: options.datasetDuckDbLease,
        operation: async (datasetDuckDbLease) => {
          await dropTableViewAndFile({ ...options, datasetDuckDbLease });
        },
      });
    },
  );
}

/** Makes the saved query a dataset linked to the upload. */
function _linkSavedQueryToUpload(): void {
  const getSavedQueries = virtualSourceGetAllMock.getMockImplementation()!;
  virtualSourceGetAllMock.mockImplementation(
    async (filters?: {
      where?: { linked_source_dataset_id?: { eq?: string } };
    }) => {
      return filters?.where?.linked_source_dataset_id?.eq === UPLOAD_ID
        ? [{ datasetId: QUERY_ID }]
        : await getSavedQueries(filters);
    },
  );
}

/**
 * Starts a refresh, and waits until it can go no further while the running
 * query holds the datasets.
 */
async function _startRefresh(): Promise<Readonly<{ done: Promise<void> }>> {
  const coordinate = vi.spyOn(
    DatasetDuckDbCoordinator,
    "runCoordinatedDatasetDuckDbOperation",
  );
  const done = clearCachedDatasetRows({
    datasetId: UPLOAD_ID,
    userId: LOCATED_USER_ID,
    workspaceId: LOCATED_WORKSPACE_ID,
  });
  await vi.waitFor(() => {
    expect(coordinate).toHaveBeenCalled();
  });
  return { done };
}

/** Changes the source and refreshes it, once, when `step` is reached. */
function _refreshDuring(
  options: Readonly<{
    harness: NodeDuckDbHarness;
    step: "the source read" | "the final SQL";
  }>,
): Readonly<{ finish: () => Promise<void> }> {
  const { harness, step } = options;
  const refresh: { current?: Readonly<{ done: Promise<void> }> } = {};
  const refreshOnce = async () => {
    if (refresh.current === undefined) {
      _setSourceCity({ harness, city: "Lima" });
      refresh.current = await _startRefresh();
    }
  };
  if (step === "the source read") {
    const readSource = acquireMock.getMockImplementation()!;
    acquireMock.mockImplementationOnce(async (...args) => {
      const oldRows = await readSource(...args);
      await refreshOnce();
      return oldRows;
    });
  } else {
    const { runRawQuery } = harness;
    vi.spyOn(harness, "runRawQuery").mockImplementation(
      async (sql, queryOptions) => {
        if (sql === LINKED_SQL) {
          await refreshOnce();
        }
        return await runRawQuery(sql, queryOptions);
      },
    );
  }
  return {
    finish: async () => {
      expect(refresh.current).toBeDefined();
      await refresh.current!.done;
    },
  };
}

beforeEach(async () => {
  await AvaDexie.DB.open();
  resetExecutedLocationRefreshState();
});

afterEach(async () => {
  vi.restoreAllMocks();
  resetTrackedLocationLookupsForTest();
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
  await AvaDexie.DB.delete();
});

describe("refreshing a dataset while a query reads it", () => {
  it.each(["the source read", "the final SQL"] as const)(
    "leaves no old rows stored when it starts during %s",
    async (step) => {
      await runWithExecutedNodeDuckDb(async ({ harness }) => {
        resetVirtualSourceCatalog(harness);
        _coordinateDrops(harness);
        _linkSavedQueryToUpload();
        _setSourceCity({ harness, city: "Bogota" });
        const mediator = await createVirtualSourceMediator({
          relationCache: DexieRelationCache,
        });
        const refresh = _refreshDuring({ harness, step });

        const running = await mediator.runQuery({ rawSql: LINKED_SQL });
        expect(running.data).toMatchObject([{ city: "Bogota" }]);
        await refresh.finish();

        expect(await AvaDexie.DB.RelationCacheEntry.toArray()).toEqual([]);
        const refreshed = await mediator.runQuery({ rawSql: LINKED_SQL });
        expect(refreshed.data).toMatchObject([{ city: "Lima" }]);
      });
    },
  );
});
