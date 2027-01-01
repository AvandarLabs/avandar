/**
 * Changing a located source, or ending access to it, at a chosen step of a
 * publication.
 */
import { expect, vi } from "vitest";
import {
  harness,
  MIDDLE_ID,
  OUTER_ID,
  SIBLING_ID,
} from "@/clients/__tests__/dashboardLocatedPublication.fixtures";
import { locatedPublicationMocks as mocks } from "@/clients/__tests__/dashboardLocatedPublication.mocks";
import {
  FOUND_LOCATION_ID,
  LOCATED_DATASET_ID,
  LOCATED_WORKSPACE_ID,
  makeFoundLocationForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { getScopeDependencies } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationScopeState";
import { DexieRelationCache } from "@/clients/qetl/RelationCache/DexieRelationCache/DexieRelationCache";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { RelationCacheWrite } from "$/models/relations/RelationCachePort/RelationCachePort.types";

/** Longer than saving the published query's rows takes. */
const SETTLE_MS = 50;

/** How much longer each refused request takes than the one before it. */
const ANSWER_STEP_MS = 5;

/** Datasets that no published chart reads. */
export const UNPUBLISHED_ID =
  "22222222-2222-4222-8222-222222222241" as Dataset.Id;
/** A second dataset that no published chart reads. */
export const SHARED_UNPUBLISHED_ID =
  "22222222-2222-4222-8222-222222222242" as Dataset.Id;

/** Publish settings that copy the sibling's stored file whole. */
export const COPIED_SIBLING_SETTINGS: PublishSettings.T = {
  version: 1,
  slices: { [SIBLING_ID]: { mode: "all_columns" } },
};

type RefusedColumnRequest = Readonly<{
  datasetIds: readonly Dataset.Id[];
  status: 401 | 403;
}>;

/** A refused request that names only unpublished datasets. */
export const REFUSED_UNPUBLISHED_REQUEST: RefusedColumnRequest = {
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

function _wait(durationMs: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, durationMs);
  });
}

/** Counts writes of one dataset's rows to the storage tier. */
export function _spyOnWrites(
  datasetId: Dataset.Id = MIDDLE_ID,
): Readonly<{ count: () => number }> {
  const write = vi.spyOn(DexieRelationCache, "write");
  return {
    count: (): number => {
      // The spy types its calls as `never` for a readonly rest parameter.
      const writes = write.mock.calls.flat() as RelationCacheWrite[];
      return writes.filter(({ identity }) => {
        return identity.relation.id === datasetId;
      }).length;
    },
  };
}

/** Runs `change` once the published query has read the middle query. */
export function _changeAfterOuterSql(change: () => Promise<void>): void {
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
 * Runs `change` once the located rows are read, saved as rows of
 * `savedDatasetId`, and waiting. The sibling has no locations and is copied
 * whole, so its copy can arrive last.
 */
export function _changeAfterLocatedRows(
  change: () => Promise<void>,
  savedDatasetId?: Dataset.Id,
): void {
  const writes = _spyOnWrites(savedDatasetId);
  mocks.downloadDataset.mockImplementation(async () => {
    await vi.waitFor(() => {
      expect(writes.count()).toBe(1);
    });
    await _wait(SETTLE_MS);
    await change();
    return new Blob(["sibling"]);
  });
}

/** Runs `change` once the publish is planned and before it reads any row. */
export function _changeDuringClaim(change: () => Promise<void>): void {
  const claim = mocks.claim.getMockImplementation();
  mocks.claim.mockImplementation(async (options) => {
    await change();
    return await claim?.(options);
  });
}

/** Moves one match by hand, leaving every other location answer current. */
export async function _editFoundLocation(): Promise<void> {
  mocks.foundLocations.mockResolvedValue([EDITED_MATCH]);
  await getScopeDependencies().queryClient.invalidateQueries({
    queryKey: ["GeocodedAddressClient"],
  });
}

/** Has the server refuse a column request that names the nested source. */
export async function _refuseSourceColumns(status: 401 | 403): Promise<void> {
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
export async function _refuseColumnsInTurn(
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

/** Has the server refuse another query that names only `datasetId`. */
export async function _refuseOtherQuery(
  options: Readonly<{
    datasetId: Dataset.Id;
    mock: "workspaces" | "datasets" | "virtualDatasets";
  }>,
): Promise<void> {
  const { datasetId, mock } = options;
  const epoch = LocationReadScope.getDatasetEpoch(datasetId);
  mocks[mock].mockRejectedValueOnce(
    Object.assign(new Error("refused"), { status: 403 }),
  );
  await expect(
    WorkspaceQuerySession.runQuery({
      workspaceId: LOCATED_WORKSPACE_ID,
      rawSql: `SELECT * FROM "${datasetId}"`,
    }),
  ).rejects.toThrow();
  expect(LocationReadScope.getDatasetEpoch(datasetId)).toBe(epoch + 1);
}

/** The bytes the storage tier holds for the middle query. */
export async function _readMiddlePayload(): Promise<Uint8Array | undefined> {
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
