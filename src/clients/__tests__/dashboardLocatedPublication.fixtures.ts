/**
 * Located and virtual datasets, mock defaults and publish helpers for the
 * located publication integration tests.
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { Model } from "@avandar/models";
import { QueryClient } from "@tanstack/react-query";
import { expect, vi } from "vitest";
import { locatedPublicationMocks as mocks } from "@/clients/__tests__/dashboardLocatedPublication.mocks";
import { createNodeDuckDbHarness } from "@/clients/__tests__/locationRefresh.executed.fixtures";
import { SNAPSHOT_REVISION } from "@/clients/dashboards/DashboardClient/__tests__/dashboardTransitionConstants";
import { resetTrackedLocationLookupsForTest } from "@/clients/DuckDbClient/locationLookupLifecycle/locationLookupLifecycle";
import {
  FOUND_LOCATION_ID,
  LOCATED_DATASET_ID,
  LOCATED_USER_ID,
  LOCATED_WORKSPACE_ID,
  makeFoundLocationForTest,
  makeLocatedColumnForTest,
  makeLocatedColumnsForTest,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import { withDuckDb } from "../../../tests/integration/queries/executedDuckDb";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { NodeDuckDbHarness } from "@/clients/__tests__/locationRefresh.executed.fixtures";

/** The message shown when a location source cannot be read. */
export const INCOMPLETE_LOCATIONS_COPY =
  "Nothing new was published because locations for some of the data this dashboard uses could not be read. Check your internet connection, then publish again. If it still fails, check the location settings for that data.";
/** A stored dataset that reads no location source. */
export const SIBLING_ID = "22222222-2222-4222-8222-222222222231" as Dataset.Id;
/** A virtual dataset reading the located dataset. */
export const MIDDLE_ID = "22222222-2222-4222-8222-222222222232" as Dataset.Id;
/** A virtual dataset reading the middle one. */
export const OUTER_ID = "22222222-2222-4222-8222-222222222233" as Dataset.Id;

/** The located dataset's stored rows. */
export const ROWS_SQL = `SELECT * FROM (VALUES
  (1, '123 Main St', 'Bogota'),
  (2, '456 Oak Ave', 'Lima')
) AS t(row_id, street, city)`;

const FOUND = makeFoundLocationForTest({
  id: FOUND_LOCATION_ID,
  addressKey: "123 main st, bogota",
  addressText: "123 Main St, Bogota",
  latitude: 4.6097,
  longitude: -74.0817,
  precision: "address",
  source: "provider",
});

/** Catalog columns of the located, sibling and outer datasets. */
export const COLUMNS: DatasetColumn.T[] = [
  makeLocatedColumnForTest({
    id: "33333333-3333-4333-8333-333333333309" as DatasetColumn.Id,
    originalName: "row_id",
    name: "row_id",
    originalDataType: "INTEGER",
    detectedDataType: "INTEGER",
    dataType: "bigint",
    columnIdx: 0,
  }),
  ...makeLocatedColumnsForTest().map((column, index) => {
    return { ...column, columnIdx: index + 1 };
  }),
  makeLocatedColumnForTest({
    id: "33333333-3333-4333-8333-333333333331" as DatasetColumn.Id,
    datasetId: SIBLING_ID,
    originalName: "name",
    name: "name",
    originalDataType: "VARCHAR",
    detectedDataType: "VARCHAR",
    dataType: "varchar",
    columnIdx: 0,
  }),
  ...["row_id", "latitude"].map((name, columnIdx) => {
    return makeLocatedColumnForTest({
      id: `33333333-3333-4333-8333-33333333335${columnIdx}` as DatasetColumn.Id,
      datasetId: OUTER_ID,
      originalName: name,
      name,
      originalDataType: "DOUBLE",
      detectedDataType: "DOUBLE",
      dataType: "double",
      columnIdx,
    });
  }),
];

/** Each virtual dataset's current definition. */
export const sqlById = new Map<Dataset.Id, string>();

function _makeDataset({
  id,
  sourceType,
}: Readonly<{
  id: Dataset.Id;
  sourceType: Dataset.T["sourceType"];
}>): Dataset.T {
  return Model.make("Dataset", {
    createdAt: "2026-08-14T00:00:00.000Z",
    dateOfLastSync: undefined,
    description: undefined,
    id,
    isRestricted: false,
    name: `Dataset ${id}`,
    sourceType,
    ownerId: LOCATED_USER_ID as Dataset.T["ownerId"],
    ownerProfileId:
      "66666666-6666-4666-8666-666666666666" as Dataset.T["ownerProfileId"],
    workspaceId: LOCATED_WORKSPACE_ID,
    updatedAt: "2026-08-14T00:00:00.000Z",
  });
}

/** The located, sibling, middle and outer datasets. */
export const DATASETS: Dataset.T[] = [
  _makeDataset({ id: LOCATED_DATASET_ID, sourceType: "csv_file" }),
  _makeDataset({ id: SIBLING_ID, sourceType: "csv_file" }),
  _makeDataset({ id: MIDDLE_ID, sourceType: "virtual" }),
  _makeDataset({ id: OUTER_ID, sourceType: "virtual" }),
];

type Filters = Readonly<{
  where?: {
    id?: { in?: readonly string[] };
    dataset_id?: { in?: readonly string[]; eq?: string };
  };
}>;

let locationQueryClient: QueryClient;
/** The native DuckDB harness of the test that is running. */
export let harness: NodeDuckDbHarness;

/** Publish settings that limit only the sibling dataset. */
export const LIMITED_SETTINGS: PublishSettings.T = {
  version: 1,
  slices: {
    [SIBLING_ID]: { mode: "custom", columns: ["name"], rowFilters: [] },
  },
};
/** Publish settings that limit nothing. */
export const DEFAULT_SETTINGS: PublishSettings.T = { version: 1, slices: {} };

/** Answers catalog reads from the datasets above. */
function _resetCatalogMocks(): void {
  mocks.datasets.mockImplementation(async (filters?: Filters) => {
    return DATASETS.filter((dataset) => {
      return (
        !filters?.where?.id?.in || filters.where.id.in.includes(dataset.id)
      );
    });
  });
  mocks.columns.mockImplementation(async (filters?: Filters) => {
    const ids = filters?.where?.dataset_id?.in;
    return COLUMNS.filter((column) => {
      return !ids || ids.includes(column.datasetId);
    });
  });
  mocks.virtualDatasets.mockImplementation(async (filters?: Filters) => {
    return [...sqlById]
      .filter(([datasetId]) => {
        const ids = filters?.where?.dataset_id?.in;
        return !ids || ids.includes(datasetId);
      })
      .map(([datasetId, rawSql]) => {
        return { datasetId, rawSql };
      });
  });
  mocks.virtualDataset.mockImplementation(async (filters: Filters) => {
    const datasetId = filters.where!.dataset_id!.eq as Dataset.Id;
    return { datasetId, rawSql: sqlById.get(datasetId) };
  });
  mocks.csvSources.mockImplementation(async (filters?: Filters) => {
    return (filters?.where?.dataset_id?.in ?? []).map((datasetId) => {
      return { datasetId };
    });
  });
}

/** Gives the located dataset settings and one found location. */
function _resetLocationMocks(): void {
  mocks.locationSettings.mockImplementation(
    async ({ datasetId }: { datasetId: Dataset.Id }) => {
      return datasetId === LOCATED_DATASET_ID
        ? makeLocationSettingsForTest()
        : undefined;
    },
  );
  mocks.locationSettingsList.mockImplementation(async (filters: Filters) => {
    return filters.where?.dataset_id?.in?.includes(LOCATED_DATASET_ID)
      ? [makeLocationSettingsForTest()]
      : [];
  });
  mocks.foundLocations.mockResolvedValue([FOUND]);
}

/** Lets a publish claim, upload and commit. */
function _resetPublishMocks(): void {
  mocks.dashboard.mockResolvedValue(undefined);
  mocks.slug.mockResolvedValue(undefined);
  mocks.publishSettings.mockResolvedValue(undefined);
  mocks.session.mockResolvedValue({ user: { id: LOCATED_USER_ID } });
  mocks.workspaces.mockResolvedValue([{ id: LOCATED_WORKSPACE_ID }]);
  mocks.acquire.mockImplementation(async (datasetId: Dataset.Id) => {
    const sql = datasetId === SIBLING_ID ? "SELECT 'a' AS name" : ROWS_SQL;
    return { parquetBlob: await harness.writeParquetBlobFromSql(sql) };
  });
  mocks.downloadDataset.mockResolvedValue(new Blob(["sibling"]));
  mocks.uploadDataset.mockResolvedValue(undefined);
  mocks.uploadMap.mockResolvedValue(undefined);
  mocks.reconcile.mockResolvedValue(undefined);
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
    async ({
      dashboard,
      updateModel,
    }: {
      dashboard: Dashboard.T;
      updateModel: Partial<Dashboard.T>;
    }) => {
      return { ...dashboard, ...updateModel };
    },
  );
  mocks.abort.mockResolvedValue(undefined);
}

/** A fresh query client for location answers. */
function _createLocationQueryClient(): QueryClient {
  locationQueryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 360_000 } },
  });
  return locationQueryClient;
}

/** Forgets every cached location answer, as an invalidation does. */
export function _dropCachedAnswers(): void {
  locationQueryClient.clear();
  AvaQueryClient.clear();
  CatalogReads.resetForTest();
  CatalogReads.setDependenciesForTest({
    queryClient: locationQueryClient,
    isOnline: () => {
      return true;
    },
  });
}

/** Clears every cache and restores the default datasets, answers and SQL. */
export async function _resetPublicationState(): Promise<void> {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  AvaQueryClient.clear();
  QueryableRelationColumns.clear();
  resetTrackedLocationLookupsForTest();
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
  await AvaDexie.DB.RelationCacheEntry.clear();
  await AvaDexie.DB.RelationCachePayload.clear();
  LocationReadScope.setDependenciesForTest({
    queryClient: _createLocationQueryClient(),
    duckDbClient: {
      dropTableViewAndFile: (options) => {
        return harness.dropTableViewAndFile(options);
      },
    },
  });
  _dropCachedAnswers();
  LocationReadScope.onAuthChange("SIGNED_IN", LOCATED_USER_ID);
  sqlById.clear();
  sqlById.set(MIDDLE_ID, `SELECT * FROM "${LOCATED_DATASET_ID}"`);
  sqlById.set(OUTER_ID, `SELECT * FROM "${MIDDLE_ID}"`);
  _resetCatalogMocks();
  _resetLocationMocks();
  _resetPublishMocks();
}

/** Runs a test body against a native DuckDB connection. */
export async function _withNativeDuckDb(
  run: () => Promise<void>,
): Promise<void> {
  await withDuckDb(async (connection) => {
    harness = await createNodeDuckDbHarness(connection);
    mocks.harness.current = harness;
    try {
      await run();
    } finally {
      // Ending access queues drops that still need this open connection. One
      // left behind would hold its dataset's lease into the next test.
      await LocationReadScope.flushPendingCleanups();
      harness.cleanup();
    }
  });
}

/**
 * The rows of the parquet last uploaded for `datasetId`. DuckDB reuses what it
 * read from a path, so a test that reads two uploads names a file for each.
 */
export async function _readUploadedRows({
  datasetId,
  fileName = "uploaded.parquet",
  orderBy = "row_id",
}: Readonly<{
  datasetId: Dataset.Id;
  fileName?: string;
  orderBy?: string;
}>): Promise<Array<Record<string, unknown>>> {
  const upload = mocks.uploadDataset.mock.calls.findLast(([options]) => {
    return options.datasetId === datasetId;
  });
  expect(upload).toBeDefined();
  const blob: Blob = upload![0].parquetBlob;
  const filePath = path.join(harness.dir, fileName);
  writeFileSync(filePath, Buffer.from(await blob.arrayBuffer()));
  return await harness.readRows(
    `SELECT * FROM read_parquet('${filePath}') ORDER BY ${orderBy}`,
  );
}

/** Publish settings that limit only the outer dataset. */
export const LIMITED_VIRTUAL_SETTINGS: PublishSettings.T = {
  version: 1,
  slices: {
    [OUTER_ID]: {
      mode: "custom",
      columns: ["row_id", "latitude"],
      rowFilters: [],
    },
  },
};
