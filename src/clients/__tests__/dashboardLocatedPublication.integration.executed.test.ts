/**
 * Publishing virtual datasets that read a located dataset: every nested
 * location source must be complete before anything is uploaded.
 */

import "fake-indexeddb/auto";
import path from "node:path";
import { prop } from "@avandar/utils";
import { i18n } from "@lingui/core";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  INCOMPLETE_LOCATIONS_COPY,
  SIBLING_ID,
  MIDDLE_ID,
  OUTER_ID,
  ROWS_SQL,
  COLUMNS,
  sqlById,
  harness,
  LIMITED_SETTINGS,
  DEFAULT_SETTINGS,
  _resetCatalogMocks,
  _resetLocationMocks,
  _resetPublishMocks,
  _createLocationQueryClient,
  _dropCachedAnswers,
  _withNativeDuckDb,
  _readUploadedRows,
  LIMITED_VIRTUAL_SETTINGS,
} from "@/clients/__tests__/dashboardLocatedPublication.fixtures";
import { locatedPublicationMocks as mocks } from "@/clients/__tests__/dashboardLocatedPublication.mocks";
import {
  _breakLocationSource,
  _publish,
} from "@/clients/__tests__/dashboardLocatedPublication.publish.fixtures";
import { resetTrackedLocationLookupsForTest } from "@/clients/DuckDbClient/locationLookupLifecycle/locationLookupLifecycle";
import {
  LOCATED_DATASET_ID,
  LOCATED_USER_ID,
  makeLocatedColumnForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import { Logger } from "@/utils/Logger";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";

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
  const locationQueryClient = _createLocationQueryClient();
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

        const rows = await _readUploadedRows({ datasetId: OUTER_ID });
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

      const rows = await _readUploadedRows({ datasetId: OUTER_ID });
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
      expect(types.map(prop("column_type"))).toEqual([
        "DOUBLE",
        "DOUBLE",
        "VARCHAR",
      ]);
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

        expect(
          await _readUploadedRows({
            datasetId: LOCATED_DATASET_ID,
            orderBy: "street",
          }),
        ).toEqual([{ street: "123 Main St", latitude_2: 4.6097 }]);
      }
    });
  });

  it("keeps an intentional projection that omits the location outputs", async () => {
    sqlById.set(
      MIDDLE_ID,
      `SELECT row_id, street FROM "${LOCATED_DATASET_ID}"`,
    );
    await _withNativeDuckDb(async () => {
      await _publish({ settings: DEFAULT_SETTINGS });

      const rows = await _readUploadedRows({ datasetId: OUTER_ID });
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
