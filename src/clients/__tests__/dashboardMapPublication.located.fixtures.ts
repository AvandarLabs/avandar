/**
 * Mock defaults, edits, and publish helpers for the located map publication
 * tests.
 */
import { createWebLogger } from "@avandar/logger";
import { QueryClient } from "@tanstack/react-query";
import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { DashboardParsers } from "$/models/Dashboard/DashboardParsers";
import {
  COLUMNS,
  DATASETS,
  EDITED_POSITION,
  FIRST_POSITION,
  LOCATED_MAP,
  LOCATED_ROWS_SQL,
  VIRTUAL_DATASET_ID,
  VIRTUAL_MAP,
  VIRTUAL_SQL,
} from "@/clients/__tests__/dashboardMapPublication.located.data";
import { locatedMapMocks as mocks } from "@/clients/__tests__/dashboardMapPublication.located.mocks";
import { createNodeDuckDbHarness } from "@/clients/__tests__/locationRefresh.executed.fixtures";
import {
  DASHBOARD,
  PREVIOUS_REVISION,
  SNAPSHOT_REVISION,
} from "@/clients/dashboards/DashboardClient/__tests__/dashboardTransitionConstants";
import { publishDashboard } from "@/clients/dashboards/DashboardClient/publishDashboard";
import { resetTrackedLocationLookupsForTest } from "@/clients/DuckDbClient/locationLookupLifecycle/locationLookupLifecycle";
import { MapSnapshotJson } from "@/clients/maps/MapSnapshot/MapSnapshotJson/MapSnapshotJson";
import {
  LOCATED_DATASET_ID,
  LOCATED_USER_ID,
  LOCATED_WORKSPACE_ID,
  makeFoundLocationForTest,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import { withDuckDb } from "../../../tests/integration/queries/executedDuckDb";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { NodeDuckDbHarness } from "@/clients/__tests__/locationRefresh.executed.fixtures";
import type { MapSnapshot } from "@/clients/maps/MapSnapshot/MapSnapshot.types";

let locationQueryClient: QueryClient;
/** The native DuckDB harness of the test that is running. */
export let harness: NodeDuckDbHarness;

type Filters = Readonly<{
  where?: {
    id?: { in?: readonly string[] };
    dataset_id?: { in?: readonly string[]; eq?: string };
  };
}>;

function _matchesDataset({
  filters,
  id,
}: Readonly<{ filters: Filters | undefined; id: string }>): boolean {
  const { in: ids, eq } = filters?.where?.dataset_id ?? {};
  return (!ids || ids.includes(id)) && (!eq || eq === id);
}

function _resetCatalog(): void {
  mocks.datasets.mockImplementation(async (filters?: Filters) => {
    return DATASETS.filter(({ id }) => {
      return !filters?.where?.id?.in || filters.where.id.in.includes(id);
    });
  });
  mocks.columns.mockImplementation(async (filters?: Filters) => {
    return COLUMNS.filter(({ datasetId }) => {
      return _matchesDataset({ filters, id: datasetId });
    });
  });
  mocks.virtualDatasets.mockImplementation(async (filters?: Filters) => {
    return _matchesDataset({ filters, id: VIRTUAL_DATASET_ID })
      ? [{ datasetId: VIRTUAL_DATASET_ID, rawSql: VIRTUAL_SQL }]
      : [];
  });
  mocks.csvSources.mockImplementation(async (filters?: Filters) => {
    return DATASETS.filter(({ id, sourceType }) => {
      return sourceType === "csv_file" && _matchesDataset({ filters, id });
    }).map(({ id }) => {
      return { datasetId: id };
    });
  });
  mocks.map.mockImplementation(async ({ id }: { id: AvaMap.Id }) => {
    return [VIRTUAL_MAP, LOCATED_MAP].find((map) => {
      return map.id === id;
    });
  });
  mocks.jitterSalt.mockResolvedValue("map-salt");
  mocks.session.mockResolvedValue({ user: { id: LOCATED_USER_ID } });
  mocks.workspaces.mockResolvedValue([{ id: LOCATED_WORKSPACE_ID }]);
  mocks.acquireDataset.mockImplementation(async (datasetId: Dataset.Id) => {
    return {
      parquetBlob: await harness.writeParquetBlobFromSql(
        datasetId === LOCATED_DATASET_ID
          ? LOCATED_ROWS_SQL
          : "SELECT 'a' AS name",
      ),
    };
  });
}

function _setFoundPosition(position: readonly [number, number]): void {
  const [longitude, latitude] = position;
  mocks.foundLocations.mockResolvedValue([
    makeFoundLocationForTest({
      addressKey: "123 main st, bogota",
      addressText: "123 Main St, Bogota",
      latitude,
      longitude,
    }),
  ]);
}

function _resetPublication(): void {
  mocks.uploadDataset.mockResolvedValue(undefined);
  mocks.uploadMapObject.mockResolvedValue({ error: null });
  mocks.reconcile.mockResolvedValue(undefined);
  mocks.abort.mockResolvedValue(undefined);
  mocks.claim.mockImplementation(
    async ({ dashboard }: { dashboard: Dashboard.T }) => {
      return {
        ...dashboard,
        snapshotTransitionKind: "publish",
        snapshotTransitionRevision: SNAPSHOT_REVISION,
      };
    },
  );
  mocks.commit.mockImplementation(
    async (options: {
      dashboard: Dashboard.T;
      updateModel: Partial<Dashboard.T>;
    }) => {
      return { ...options.dashboard, ...options.updateModel };
    },
  );
}

/** Signs the publisher in with cold caches and the first found position. */
export async function resetLocatedMapPublication(): Promise<void> {
  AvaQueryClient.clear();
  QueryableRelationColumns.clear();
  resetTrackedLocationLookupsForTest();
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
  await AvaDexie.DB.RelationCacheEntry.clear();
  await AvaDexie.DB.RelationCachePayload.clear();
  locationQueryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 360_000 } },
  });
  LocationReadScope.setDependenciesForTest({
    queryClient: locationQueryClient,
    duckDbClient: {
      dropTableViewAndFile: (options) => {
        return harness.dropTableViewAndFile(options);
      },
    },
  });
  CatalogReads.setDependenciesForTest({
    queryClient: locationQueryClient,
    isOnline: () => {
      return true;
    },
  });
  LocationReadScope.onAuthChange("SIGNED_IN", LOCATED_USER_ID);
  _resetCatalog();
  _resetPublication();
  mocks.locationSettings.mockImplementation(
    async ({ datasetId }: { datasetId: Dataset.Id }) => {
      return datasetId === LOCATED_DATASET_ID
        ? makeLocationSettingsForTest()
        : undefined;
    },
  );
  _setFoundPosition(FIRST_POSITION);
}

/** Moves the address's found location, as choosing another match does. */
export async function editFoundLocation(): Promise<void> {
  _setFoundPosition(EDITED_POSITION);
  await locationQueryClient.invalidateQueries({
    queryKey: ["GeocodedAddressClient"],
  });
}

/** Saves new location settings that still find the same address. */
export async function editLocationSettings(): Promise<void> {
  mocks.locationSettings.mockImplementation(
    async ({ datasetId }: { datasetId: Dataset.Id }) => {
      return datasetId === LOCATED_DATASET_ID
        ? makeLocationSettingsForTest({
            countryCode: "co",
            updatedAt: "2026-12-27T10:00:00.000Z",
          })
        : undefined;
    },
  );
  await locationQueryClient.invalidateQueries({
    queryKey: ["DatasetGeocodingBindingClient"],
  });
}

/** Makes every later read of the found locations fail. */
export async function breakFoundLocations(): Promise<void> {
  mocks.foundLocations.mockRejectedValue(new Error("unavailable"));
  locationQueryClient.removeQueries({ queryKey: ["GeocodedAddressClient"] });
}

/**
 * Runs a test body against a native DuckDB connection.
 *
 * Revoking access queues a cleanup query that nothing awaits. It has to finish
 * before the connection closes, or it never settles and holds the dataset's
 * DuckDB queue, which makes every later test wait for its turn.
 */
export async function withLocatedDuckDb(
  run: () => Promise<void>,
): Promise<void> {
  await withDuckDb(async (connection) => {
    harness = await createNodeDuckDbHarness(connection);
    mocks.harness.current = harness;
    try {
      await run();
    } finally {
      try {
        await LocationReadScope.flushPendingCleanups();
      } finally {
        harness.cleanup();
      }
    }
  });
}

function _makePage(
  options: Readonly<{
    maps: readonly AvaMap.T[];
    chartDatasetIds: readonly Dataset.Id[];
    isRepublish: boolean;
  }>,
): Dashboard.T {
  return {
    ...DASHBOARD,
    workspaceId: LOCATED_WORKSPACE_ID,
    visibility: options.isRepublish ? "public" : "draft",
    snapshotRevision: options.isRepublish ? PREVIOUS_REVISION : undefined,
    config: {
      content: [
        ...options.maps.map(({ id }) => {
          return { type: "Map", props: { id: `map-${id}`, mapId: id } };
        }),
        ...options.chartDatasetIds.map((id) => {
          return {
            type: "DataViz",
            props: {
              id: `chart-${id}`,
              nlQuery: {
                rawSql: `SELECT ${
                  id === LOCATED_DATASET_ID || id === VIRTUAL_DATASET_ID
                    ? "street"
                    : "name"
                } FROM "${id}"`,
              },
            },
          };
        }),
      ],
    },
  };
}

/**
 * Publishes a page of `maps` and one chart per dataset to the public web. A
 * republish replaces an earlier version, using the choices saved with it.
 */
export async function publishPage(
  options: Readonly<{
    settings: PublishSettings.T;
    maps: readonly AvaMap.T[];
    chartDatasetIds?: readonly Dataset.Id[];
    isRepublish?: boolean;
  }>,
): Promise<Dashboard.T> {
  const { settings, maps, chartDatasetIds = [], isRepublish = false } = options;
  return await publishDashboard({
    context: {
      clientLogger: createWebLogger({ enabled: false }),
      dbClient: AvaSupabase.db(),
      parsers: DashboardParsers,
      getDashboardById: async () => {
        return _makePage({ maps, chartDatasetIds, isRepublish });
      },
      validateDashboardSlug: async () => {
        return { isValid: true };
      },
      getPublishSettings: async () => {
        return { settings, updatedAt: undefined };
      },
      savePublishSettings: async (saved) => {
        return { settings: saved.settings, updatedAt: DASHBOARD.updatedAt };
      },
    },
    params: {
      dashboardId: DASHBOARD.id,
      visibility: "public",
      ...(isRepublish
        ? {}
        : { publishSettings: { settings, expectedUpdatedAt: undefined } }),
    },
  });
}

/** The map snapshots written to public storage, in the order written. */
export async function readUploadedMaps(): Promise<MapSnapshot[]> {
  return await Promise.all(
    mocks.uploadMapObject.mock.calls.map(async (uploadArguments) => {
      const body: Blob = uploadArguments[1];
      return MapSnapshotJson.fromJson(await body.text());
    }),
  );
}

/** The columns of the rows uploaded for a dataset. */
export async function readUploadedColumns(
  datasetId: Dataset.Id,
): Promise<string[]> {
  const upload = mocks.uploadDataset.mock.calls.find(([options]) => {
    return options.datasetId === datasetId;
  });
  return await harness.describeParquetBlob(upload![0].parquetBlob);
}
