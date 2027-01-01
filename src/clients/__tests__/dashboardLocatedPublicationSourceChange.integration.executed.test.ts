/**
 * Publishing a saved query whose nested location source changes, or whose
 * access ends, after its rows were read: only rows read after the change may
 * be saved or uploaded, and nothing once access is lost.
 */

import "fake-indexeddb/auto";
import { i18n } from "@lingui/core";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import {
  _readUploadedRows,
  _resetPublicationState,
  _withNativeDuckDb,
  DEFAULT_SETTINGS,
  harness,
  MIDDLE_ID,
  OUTER_ID,
  SIBLING_ID,
} from "@/clients/__tests__/dashboardLocatedPublication.fixtures";
import { locatedPublicationMocks as mocks } from "@/clients/__tests__/dashboardLocatedPublication.mocks";
import {
  _breakLocationSource,
  _publish,
} from "@/clients/__tests__/dashboardLocatedPublication.publish.fixtures";
import {
  FOUND_LOCATION_ID,
  LOCATED_DATASET_ID,
  LOCATED_WORKSPACE_ID,
  makeFoundLocationForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { getScopeDependencies } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationScopeState";
import { LocationSnapshotObsoleteError } from "@/clients/qetl/QueryMediator/locationSnapshotObsolete";
import { DexieRelationCache } from "@/clients/qetl/RelationCache/DexieRelationCache/DexieRelationCache";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

/** Longer than saving the published query's rows takes. */
const SETTLE_MS = 50;

/** How much longer each refused request takes than the one before it. */
const ANSWER_STEP_MS = 5;

/** Datasets that no published chart reads. */
const UNPUBLISHED_ID = "22222222-2222-4222-8222-222222222241" as Dataset.Id;
const SHARED_UNPUBLISHED_ID =
  "22222222-2222-4222-8222-222222222242" as Dataset.Id;

type RefusedColumnRequest = Readonly<{
  datasetIds: readonly Dataset.Id[];
  status: 401 | 403;
}>;

const REFUSED_UNPUBLISHED_REQUEST: RefusedColumnRequest = {
  datasetIds: [UNPUBLISHED_ID, SHARED_UNPUBLISHED_ID],
  status: 403,
};

const EDITED_MATCH = makeFoundLocationForTest({
  id: FOUND_LOCATION_ID,
  addressKey: "123 main st, bogota",
  addressText: "123 Main St, Bogota",
  latitude: 41,
  longitude: -74,
  source: "manual",
  precision: undefined,
  matchedLevel: undefined,
  confidence: undefined,
  updatedAt: "2026-12-20T12:00:00.000Z",
});

beforeAll(() => {
  i18n.load("en", {});
  i18n.activate("en");
});

beforeEach(_resetPublicationState);

afterAll(async () => {
  AvaQueryClient.clear();
  await AvaDexie.DB.delete();
});

function _wait(durationMs: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, durationMs);
  });
}

/** Counts writes of the middle query's rows to the storage tier. */
function _spyOnMiddleWrites() {
  const write = vi.spyOn(DexieRelationCache, "write");
  return {
    count: (): number => {
      return write.mock.calls.flat().filter(({ identity }) => {
        return identity.relation.id === MIDDLE_ID;
      }).length;
    },
  };
}

/** Runs `change` once the published query has read the middle query. */
function _changeAfterOuterSql(change: () => Promise<void>): void {
  const { runRawQuery } = harness;
  let hasChanged = false;
  mocks.harness.current = {
    ...harness,
    runRawQuery: async (sql, options) => {
      const result = await runRawQuery(sql, options);
      if (!hasChanged && sql.includes(MIDDLE_ID)) {
        hasChanged = true;
        await change();
      }
      return result;
    },
  };
}

/**
 * Runs `change` once the located rows are read, saved, and waiting. The sibling
 * has no locations and is copied whole, so its copy can arrive last.
 */
function _changeAfterLocatedRows(change: () => Promise<void>): void {
  const writes = _spyOnMiddleWrites();
  mocks.downloadDataset.mockImplementation(async () => {
    await vi.waitFor(() => {
      expect(writes.count()).toBe(1);
    });
    await _wait(SETTLE_MS);
    await change();
    return new Blob(["sibling"]);
  });
}

/** Moves one match by hand, leaving every other location answer current. */
async function _editFoundLocation(): Promise<void> {
  mocks.foundLocations.mockResolvedValue([EDITED_MATCH]);
  await getScopeDependencies().queryClient.invalidateQueries({
    queryKey: ["GeocodedAddressClient"],
  });
}

/** Has the server refuse a column request that names the nested source. */
async function _refuseSourceColumns(status: 401 | 403): Promise<void> {
  mocks.columns.mockRejectedValueOnce(
    Object.assign(new Error("refused"), { status }),
  );
  const columns = await CatalogReads.readDatasetColumns([
    LOCATED_DATASET_ID,
    OUTER_ID,
  ]);
  expect(columns).toBeUndefined();
}

/**
 * Has the server refuse one column request after another, each while the later
 * requests are still pending. They are answered in the order given.
 */
async function _refuseColumnsInTurn(
  requests: readonly RefusedColumnRequest[],
): Promise<void> {
  let requestCount = 0;
  mocks.columns.mockImplementation(async () => {
    const status = requests[requestCount]?.status;
    requestCount += 1;
    await _wait(ANSWER_STEP_MS * requestCount);
    throw Object.assign(new Error("refused"), { status });
  });
  // Kept columns would answer without asking the server.
  await getScopeDependencies().queryClient.invalidateQueries({
    queryKey: ["DatasetColumnClient"],
  });
  const columns = await Promise.all(
    requests.map(({ datasetIds }) => {
      return CatalogReads.readDatasetColumns(datasetIds);
    }),
  );
  expect(columns).toEqual(
    requests.map(() => {
      return undefined;
    }),
  );
}

/** Other work that reads the nested source while a publish waits. */
const OTHER_SOURCE_READS = [
  {
    reader: "another query",
    read: (): Promise<unknown> => {
      return WorkspaceQuerySession.runQuery({
        workspaceId: LOCATED_WORKSPACE_ID,
        rawSql: `SELECT * FROM "${LOCATED_DATASET_ID}"`,
      });
    },
  },
  {
    reader: "address collection",
    read: (): Promise<unknown> => {
      return WorkspaceQuerySession.collectAddressChains({
        workspaceId: LOCATED_WORKSPACE_ID,
        datasetId: LOCATED_DATASET_ID,
        addressColumnOriginalNames: ["address"],
        countryName: undefined,
        onlyMissing: false,
      });
    },
  },
] as const;

const REFUSED_LIST_CASES = OTHER_SOURCE_READS.flatMap((readCase) => {
  return (["workspaces", "datasets"] as const).flatMap((list) => {
    return ([401, 403] as const).map((status) => {
      return { ...readCase, list, status };
    });
  });
});

/** The bytes the storage tier holds for the middle query. */
async function _readMiddlePayload(): Promise<Uint8Array | undefined> {
  const entries = await AvaDexie.DB.RelationCacheEntry.toArray();
  const entry = entries.find(({ tableName }) => {
    return tableName === MIDDLE_ID;
  });
  const payload =
    entry === undefined
      ? undefined
      : await DexieRelationCache.readPayload(entry);
  return payload && new Uint8Array(await payload.arrayBuffer());
}

it("uploads only rows read after a nested source changes", async () => {
  await _withNativeDuckDb(async () => {
    const writes = _spyOnMiddleWrites();
    let writesWhenChanged: number | undefined;
    _changeAfterOuterSql(async () => {
      writesWhenChanged = writes.count();
      await _editFoundLocation();
    });

    await _publish({ settings: DEFAULT_SETTINGS });

    expect(writesWhenChanged).toBe(0);
    const rows = await _readUploadedRows({ datasetId: OUTER_ID });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      latitude: 41,
      longitude: -74,
      location_match: "placed by hand",
    });
  });
});

it("uploads nothing when a chart read the nested source before it changed", async () => {
  await _withNativeDuckDb(async () => {
    _changeAfterOuterSql(_editFoundLocation);

    await expect(
      _publish({
        settings: DEFAULT_SETTINGS,
        datasetIds: [MIDDLE_ID, OUTER_ID],
      }),
    ).rejects.toBeInstanceOf(LocationSnapshotObsoleteError);

    expect(mocks.uploadDataset).not.toHaveBeenCalled();
    expect(mocks.uploadMap).not.toHaveBeenCalled();
  });
});

it("uploads nothing and keeps saved rows when the changed source fails", async () => {
  await _withNativeDuckDb(async () => {
    await _publish({ settings: DEFAULT_SETTINGS });
    const priorPayload = await _readMiddlePayload();
    expect(priorPayload).toBeDefined();
    mocks.uploadDataset.mockClear();
    mocks.uploadMap.mockClear();
    const writes = _spyOnMiddleWrites();
    _changeAfterOuterSql(async () => {
      _breakLocationSource("found rows read");
      getScopeDependencies().queryClient.clear();
    });

    await expect(
      _publish({ settings: DEFAULT_SETTINGS, isRepublish: true }),
    ).rejects.toThrow("location results could not be read");

    expect(writes.count()).toBe(0);
    expect(await _readMiddlePayload()).toEqual(priorPayload);
    expect(mocks.uploadDataset).not.toHaveBeenCalled();
    expect(mocks.uploadMap).not.toHaveBeenCalled();
  });
});

it.each([401, 403] as const)(
  "uploads nothing and keeps saved rows when the server answers %s before the published query finishes",
  async (status) => {
    await _withNativeDuckDb(async () => {
      await _publish({ settings: DEFAULT_SETTINGS });
      const priorPayload = await _readMiddlePayload();
      expect(priorPayload).toBeDefined();
      mocks.uploadDataset.mockClear();
      const writes = _spyOnMiddleWrites();
      _changeAfterOuterSql(() => {
        return _refuseSourceColumns(status);
      });
      getScopeDependencies().queryClient.clear();

      await expect(
        _publish({ settings: DEFAULT_SETTINGS, isRepublish: true }),
      ).rejects.toMatchObject({ name: "LocationReadScopeError" });

      expect(writes.count()).toBe(0);
      expect(await _readMiddlePayload()).toEqual(priorPayload);
      expect(mocks.uploadDataset).not.toHaveBeenCalled();
      expect(mocks.uploadMap).not.toHaveBeenCalled();
    });
  },
);

it.each([
  [
    "401 after every located row was read",
    () => {
      return _refuseSourceColumns(401);
    },
  ],
  [
    "403 after every located row was read",
    () => {
      return _refuseSourceColumns(403);
    },
  ],
  [
    "403 for two other datasets and then for the nested source",
    () => {
      return _refuseColumnsInTurn([
        { datasetIds: [UNPUBLISHED_ID], status: 403 },
        { datasetIds: [SHARED_UNPUBLISHED_ID], status: 403 },
        { datasetIds: [LOCATED_DATASET_ID], status: 403 },
      ]);
    },
  ],
  [
    "403 for two other datasets and then for one of them with the nested source",
    () => {
      return _refuseColumnsInTurn([
        REFUSED_UNPUBLISHED_REQUEST,
        {
          datasetIds: [LOCATED_DATASET_ID, SHARED_UNPUBLISHED_ID],
          status: 403,
        },
      ]);
    },
  ],
  [
    "403 for two other datasets and then 401 for one of them with the nested source",
    () => {
      return _refuseColumnsInTurn([
        REFUSED_UNPUBLISHED_REQUEST,
        {
          datasetIds: [LOCATED_DATASET_ID, SHARED_UNPUBLISHED_ID],
          status: 401,
        },
      ]);
    },
  ],
] as const)(
  "uploads nothing when the server answers %s",
  async (_label, refuse) => {
    await _withNativeDuckDb(async () => {
      const change = vi.fn(refuse);
      _changeAfterLocatedRows(change);

      await expect(
        _publish({
          settings: {
            version: 1,
            slices: { [SIBLING_ID]: { mode: "all_columns" } },
          },
        }),
      ).rejects.toMatchObject({ name: "LocationReadScopeError" });

      expect(change).toHaveBeenCalledTimes(1);
      expect(mocks.uploadDataset).not.toHaveBeenCalled();
      expect(mocks.uploadMap).not.toHaveBeenCalled();
      expect(mocks.commit).not.toHaveBeenCalled();
    });
  },
);

it.each(REFUSED_LIST_CASES)(
  "uploads nothing when $reader is answered $status for the list of $list after every located row was read",
  async ({ read, list, status }) => {
    await _withNativeDuckDb(async () => {
      const change = vi.fn(async () => {
        mocks[list].mockRejectedValueOnce(
          Object.assign(new Error("refused"), { status }),
        );
        await expect(read()).rejects.toMatchObject({ status });
      });
      _changeAfterLocatedRows(change);

      await expect(
        _publish({
          settings: {
            version: 1,
            slices: { [SIBLING_ID]: { mode: "all_columns" } },
          },
        }),
      ).rejects.toMatchObject({ name: "LocationReadScopeError" });

      expect(change).toHaveBeenCalledTimes(1);
      expect(mocks.uploadDataset).not.toHaveBeenCalled();
      expect(mocks.uploadMap).not.toHaveBeenCalled();
      expect(mocks.commit).not.toHaveBeenCalled();
    });
  },
);

it.each([
  { copy: "stored copy", mock: "downloadDataset", datasetId: SIBLING_ID },
  { copy: "query definition", mock: "virtualDataset", datasetId: OUTER_ID },
] as const)(
  "ends access to a dataset whose $copy the server refuses to a publish",
  async ({ mock, datasetId }) => {
    await _withNativeDuckDb(async () => {
      const epoch = LocationReadScope.getDatasetEpoch(datasetId);
      mocks[mock].mockRejectedValue(
        Object.assign(new Error("refused"), { status: 403 }),
      );

      await expect(
        _publish({
          settings: {
            version: 1,
            slices: { [SIBLING_ID]: { mode: "all_columns" } },
          },
        }),
      ).rejects.toThrow();

      expect(LocationReadScope.getDatasetEpoch(datasetId)).toBe(epoch + 1);
      expect(mocks.commit).not.toHaveBeenCalled();
    });
  },
);
