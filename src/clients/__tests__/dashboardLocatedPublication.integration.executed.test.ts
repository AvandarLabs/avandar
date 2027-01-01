/**
 * Publishing virtual datasets that read a located dataset: every nested
 * location source must be complete before anything is uploaded.
 */
import "fake-indexeddb/auto";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { createWebLogger } from "@avandar/logger";
import { Model } from "@avandar/models";
import { i18n } from "@lingui/core";
import { QueryClient } from "@tanstack/react-query";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { Logger } from "@/utils/Logger";
import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { DashboardParsers } from "$/models/Dashboard/DashboardParsers";
import { locatedPublicationMocks as mocks } from "@/clients/__tests__/dashboardLocatedPublication.mocks";
import { createNodeDuckDbHarness } from "@/clients/__tests__/locationRefresh.executed.fixtures";
import {
  DASHBOARD,
  DASHBOARD_ID,
  SNAPSHOT_REVISION,
} from "@/clients/dashboards/DashboardClient/__tests__/dashboardTransitionConstants";
import { publishDashboard } from "@/clients/dashboards/DashboardClient/publishDashboard";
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

const INCOMPLETE_LOCATIONS_COPY =
  "Nothing new was published because locations for some of the data this dashboard uses could not be read. Check your internet connection, then publish again. If it still fails, check the location settings for that data.";
const SIBLING_ID = "22222222-2222-4222-8222-222222222231" as Dataset.Id;
const MIDDLE_ID = "22222222-2222-4222-8222-222222222232" as Dataset.Id;
const OUTER_ID = "22222222-2222-4222-8222-222222222233" as Dataset.Id;
const BROKEN_COLUMN_ID =
  "33333333-3333-4333-8333-3333333333ff" as DatasetColumn.Id;

const ROWS_SQL = `SELECT * FROM (VALUES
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

const COLUMNS: DatasetColumn.T[] = [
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

const sqlById = new Map<Dataset.Id, string>();

function _makeDataset(
  id: Dataset.Id,
  sourceType: Dataset.T["sourceType"],
): Dataset.T {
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

const DATASETS = [
  _makeDataset(LOCATED_DATASET_ID, "csv_file"),
  _makeDataset(SIBLING_ID, "csv_file"),
  _makeDataset(MIDDLE_ID, "virtual"),
  _makeDataset(OUTER_ID, "virtual"),
];

type Filters = Readonly<{
  where?: {
    id?: { in?: readonly string[] };
    dataset_id?: { in?: readonly string[]; eq?: string };
  };
}>;

let locationQueryClient: QueryClient;
let harness: NodeDuckDbHarness;

const LIMITED_SETTINGS: PublishSettings.T = {
  version: 1,
  slices: {
    [SIBLING_ID]: { mode: "custom", columns: ["name"], rowFilters: [] },
  },
};
const DEFAULT_SETTINGS: PublishSettings.T = { version: 1, slices: {} };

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
  mocks.metadata.mockImplementation(async () => {
    return {
      datasets: DATASETS,
      datasetColumns: COLUMNS,
      conceptAttributes: [],
      virtualSqlByDatasetId: new Map(sqlById),
    };
  });
}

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

function _resetPublishMocks(): void {
  mocks.session.mockResolvedValue({ user: { id: LOCATED_USER_ID } });
  mocks.workspaces.mockResolvedValue([{ id: LOCATED_WORKSPACE_ID }]);
  mocks.acquire.mockImplementation(async (datasetId: Dataset.Id) => {
    const sql =
      datasetId === SIBLING_ID ? "SELECT 'a' AS name" : ROWS_SQL;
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

/** Forgets every cached location answer, as an invalidation does. */
function _dropCachedAnswers(): void {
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

beforeAll(() => {
  i18n.load("en", {});
  i18n.activate("en");
});

beforeEach(async () => {
  vi.clearAllMocks();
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
  _dropCachedAnswers();
  LocationReadScope.onAuthChange("SIGNED_IN", LOCATED_USER_ID);
  sqlById.clear();
  sqlById.set(MIDDLE_ID, `SELECT * FROM "${LOCATED_DATASET_ID}"`);
  sqlById.set(OUTER_ID, `SELECT * FROM "${MIDDLE_ID}"`);
  _resetCatalogMocks();
  _resetLocationMocks();
  _resetPublishMocks();
});

afterAll(async () => {
  AvaQueryClient.clear();
  await AvaDexie.DB.delete();
});

async function _publish(
  options: Readonly<{
    settings: PublishSettings.T;
    isRepublish?: boolean;
    datasetIds?: readonly Dataset.Id[];
  }>,
): Promise<Dashboard.T> {
  const dashboard: Dashboard.T = {
    ...DASHBOARD,
    workspaceId: LOCATED_WORKSPACE_ID,
    config: {
      root: {},
      content: (options.datasetIds ?? [OUTER_ID, SIBLING_ID]).map((id, index) => {
        return {
          type: "DataViz",
          props: {
            id: `tile-${index}`,
            nlQuery: { rawSql: `SELECT * FROM "${id}"` },
          },
        };
      }),
    },
  };
  return await publishDashboard({
    context: {
      clientLogger: createWebLogger({ enabled: false }),
      dbClient: AvaSupabase.db(),
      parsers: DashboardParsers,
      getDashboardById: async () => {
        return dashboard;
      },
      validateDashboardSlug: async () => {
        return { isValid: true };
      },
      getPublishSettings: async () => {
        return { settings: options.settings, updatedAt: undefined };
      },
      savePublishSettings: async ({ settings }) => {
        return { settings, updatedAt: "2026-12-26T00:00:00Z" };
      },
    },
    params: {
      dashboardId: DASHBOARD_ID,
      visibility: "public",
      ...(options.isRepublish
        ? {}
        : {
            publishSettings: {
              settings: options.settings,
              expectedUpdatedAt: undefined,
            },
          }),
    },
  });
}

async function _withNativeDuckDb(run: () => Promise<void>): Promise<void> {
  await withDuckDb(async (connection) => {
    harness = await createNodeDuckDbHarness(connection);
    mocks.harness.current = harness;
    try {
      await run();
    } finally {
      harness.cleanup();
    }
  });
}

/** The rows of the parquet last uploaded for `datasetId`. */
async function _readUploadedRows(
  datasetId: Dataset.Id,
  orderBy = "row_id",
): Promise<Array<Record<string, unknown>>> {
  const upload = mocks.uploadDataset.mock.calls.findLast(([options]) => {
    return options.datasetId === datasetId;
  });
  expect(upload).toBeDefined();
  const blob: Blob = upload![0].parquetBlob;
  const filePath = path.join(harness.dir, "uploaded.parquet");
  writeFileSync(filePath, Buffer.from(await blob.arrayBuffer()));
  return await harness.readRows(
    `SELECT * FROM read_parquet('${filePath}') ORDER BY ${orderBy}`,
  );
}

type FailureMode =
  | "settings read"
  | "found rows read"
  | "broken input binding"
  | "broken output binding";

function _breakLocationSource(mode: FailureMode): void {
  const fail = async (): Promise<never> => {
    throw new Error("unavailable");
  };
  if (mode === "settings read") {
    mocks.locationSettings.mockImplementation(
      async ({ datasetId }: { datasetId: Dataset.Id }) => {
        return datasetId === LOCATED_DATASET_ID ? await fail() : undefined;
      },
    );
  } else if (mode === "found rows read") {
    mocks.foundLocations.mockImplementation(fail);
  } else {
    const broken = {
      ...makeLocationSettingsForTest(),
      ...(mode === "broken input binding"
        ? { addressColumnIds: [BROKEN_COLUMN_ID] }
        : { latitudeColumnId: BROKEN_COLUMN_ID }),
    };
    mocks.locationSettings.mockImplementation(
      async ({ datasetId }: { datasetId: Dataset.Id }) => {
        return datasetId === LOCATED_DATASET_ID ? broken : undefined;
      },
    );
  }
}

const LIMITED_VIRTUAL_SETTINGS: PublishSettings.T = {
  version: 1,
  slices: {
    [OUTER_ID]: {
      mode: "custom",
      columns: ["row_id", "latitude"],
      rowFilters: [],
    },
  },
};

const POLICIES = [
  { policy: "default", settings: DEFAULT_SETTINGS },
  { policy: "limited sibling", settings: LIMITED_SETTINGS },
  { policy: "limited virtual", settings: LIMITED_VIRTUAL_SETTINGS },
] as const;

/** The located dataset's columns when its file stores its own `latitude`. */
const STORED_LATITUDE_COLUMNS: DatasetColumn.T[] = [
  ...COLUMNS.map((column) => {
    return column.originalName === "latitude"
      ? { ...column, name: "latitude_2" }
      : column;
  }),
  makeLocatedColumnForTest({
    id: "33333333-3333-4333-8333-333333333341" as DatasetColumn.Id,
    originalName: "stored_latitude",
    name: "latitude",
    originalDataType: "VARCHAR",
    detectedDataType: "VARCHAR",
    dataType: "varchar",
    columnIdx: 10,
  }),
];

describe("publishing virtual datasets over a located dataset", () => {
  it.each(POLICIES)(
    "uploads every row with complete location outputs under the $policy policy",
    async ({ settings }) => {
      await _withNativeDuckDb(async () => {
        await _publish({ settings });

        const rows = await _readUploadedRows(OUTER_ID);
        expect(rows).toHaveLength(2);
        expect(rows[0]).toMatchObject({ latitude: 4.6097 });
        expect(rows[1]).toMatchObject({ latitude: null });
      });
    },
  );

  it("uploads typed null outputs for a verified empty lookup", async () => {
    mocks.foundLocations.mockResolvedValue([]);
    await _withNativeDuckDb(async () => {
      await _publish({ settings: DEFAULT_SETTINGS });

      const rows = await _readUploadedRows(OUTER_ID);
      expect(rows).toHaveLength(2);
      expect(rows[0]).toMatchObject({
        latitude: null,
        longitude: null,
        location_match: null,
      });
      const types = await harness.readRows(
        `DESCRIBE SELECT latitude, longitude, location_match
         FROM read_parquet('${path.join(harness.dir, "uploaded.parquet")}')`,
      );
      expect(
        types.map((row) => {
          return row.column_type;
        }),
      ).toEqual(["DOUBLE", "DOUBLE", "VARCHAR"]);
    });
  });

  it("publishes a virtual dataset that reads no broken dataset", async () => {
    sqlById.set(MIDDLE_ID, `SELECT * FROM "${SIBLING_ID}"`);
    mocks.foundLocations.mockRejectedValue(new Error("unavailable"));
    await _withNativeDuckDb(async () => {
      await _publish({ settings: DEFAULT_SETTINGS });

      expect(mocks.uploadDataset).toHaveBeenCalledTimes(2);
    });
  });

  it("uploads nothing when a directly nested source cannot be read", async () => {
    sqlById.set(OUTER_ID, `SELECT * FROM "${LOCATED_DATASET_ID}"`);
    mocks.foundLocations.mockRejectedValue(new Error("unavailable"));
    await _withNativeDuckDb(async () => {
      await expect(_publish({ settings: DEFAULT_SETTINGS })).rejects.toThrow(
        "location results could not be read",
      );

      expect(mocks.uploadDataset).not.toHaveBeenCalled();
    });
  });

  it("publishes a chosen suffixed output beside a stored column, filtered", async () => {
    mocks.columns.mockResolvedValue(STORED_LATITUDE_COLUMNS);
    mocks.acquire.mockImplementation(async () => {
      return {
        parquetBlob: await harness.writeParquetBlobFromSql(
          `SELECT *, 'kept as text' AS stored_latitude FROM (${ROWS_SQL})`,
        ),
      };
    });
    const settings: PublishSettings.T = {
      version: 1,
      slices: {
        [LOCATED_DATASET_ID]: {
          mode: "custom",
          columns: ["street", "latitude_2"],
          rowFilters: [
            {
              kind: "enum",
              columnName: "street",
              values: ["123 Main St"],
            },
          ],
        },
      },
    };
    await _withNativeDuckDb(async () => {
      for (const isRepublish of [false, true]) {
        mocks.uploadDataset.mockClear();
        await _publish({
          settings,
          isRepublish,
          datasetIds: [LOCATED_DATASET_ID],
        });

        expect(await _readUploadedRows(LOCATED_DATASET_ID, "street")).toEqual([
          { street: "123 Main St", latitude_2: 4.6097 },
        ]);
      }
    });
  });

  it("keeps an intentional projection that omits the location outputs", async () => {
    sqlById.set(MIDDLE_ID, `SELECT row_id, street FROM "${LOCATED_DATASET_ID}"`);
    await _withNativeDuckDb(async () => {
      await _publish({ settings: DEFAULT_SETTINGS });

      const rows = await _readUploadedRows(OUTER_ID);
      expect(Object.keys(rows[0] ?? {})).toEqual(["row_id", "street"]);
    });
  });

  describe.each(POLICIES)("$policy policy", ({ settings }) => {
    it.each([
      "settings read",
      "found rows read",
      "broken input binding",
      "broken output binding",
    ] as const)(
      "uploads nothing, new or republished, after a failed %s",
      async (mode) => {
        await _withNativeDuckDb(async () => {
          await _publish({ settings });
          _dropCachedAnswers();
          mocks.uploadDataset.mockClear();
          mocks.uploadMap.mockClear();
          mocks.notify.mockClear();
          const logError = vi.spyOn(Logger, "error");
          // The independent sibling is read first, so it is ready to upload
          // by the time the virtual dataset's source fails.
          _breakLocationSource(mode);

          await expect(
            _publish({ settings, isRepublish: true }),
          ).rejects.toThrow();

          expect(mocks.uploadDataset).not.toHaveBeenCalled();
          expect(mocks.uploadMap).not.toHaveBeenCalled();
          expect(mocks.commit).toHaveBeenCalledTimes(1);
          expect(mocks.notify.mock.calls.length).toBeGreaterThan(0);
          mocks.notify.mock.calls.forEach(([notification]) => {
            expect(notification).toEqual({
              title: "Unable to publish dashboard",
              message: INCOMPLETE_LOCATIONS_COPY,
            });
          });
          expect(logError).toHaveBeenCalledWith(
            expect.objectContaining({ name: "IncompleteLocationSourcesError" }),
            expect.anything(),
          );
        });
      },
    );
  });

  it("rejects a nested definition that changes to a degraded source", async () => {
    sqlById.set(MIDDLE_ID, `SELECT * FROM "${SIBLING_ID}"`);
    mocks.foundLocations.mockRejectedValue(new Error("unavailable"));
    const claim = mocks.claim.getMockImplementation()!;
    mocks.claim.mockImplementation(async (options) => {
      sqlById.set(MIDDLE_ID, `SELECT street FROM "${LOCATED_DATASET_ID}"`);
      return await claim(options);
    });
    await _withNativeDuckDb(async () => {
      await expect(_publish({ settings: DEFAULT_SETTINGS })).rejects.toThrow();

      expect(mocks.uploadDataset).not.toHaveBeenCalled();
    });
  });

  it("uploads nothing when a source is revoked after materialization", async () => {
    await _withNativeDuckDb(async () => {
      // Revokes the nested source once both snapshots have been exported.
      const exported = new Set<Dataset.Id>();
      const { runRawQuery } = harness;
      mocks.harness.current = {
        ...harness,
        runRawQuery: async (sql, options) => {
          const result = await runRawQuery(sql, options);
          [SIBLING_ID, MIDDLE_ID].forEach((datasetId) => {
            if (sql.includes("_ava_slice") && sql.includes(datasetId)) {
              exported.add(datasetId);
              if (exported.size === 2) {
                LocationReadScope.revoke(LOCATED_DATASET_ID);
              }
            }
          });
          return result;
        },
      };

      await expect(_publish({ settings: DEFAULT_SETTINGS })).rejects.toThrow();

      expect(exported.size).toBe(2);
      expect(mocks.uploadDataset).not.toHaveBeenCalled();
    });
  });
});
