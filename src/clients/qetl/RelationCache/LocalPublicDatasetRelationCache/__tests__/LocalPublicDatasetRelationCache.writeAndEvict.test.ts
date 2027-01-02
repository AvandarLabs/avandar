import "fake-indexeddb/auto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  makePrincipalKeyFromPublicSession,
  makePrincipalKeyFromWorkspaceSession,
} from "$/models/relations/RelationCacheKey/RelationCacheKey";
import { RelationCacheWriteFailedError } from "$/models/relations/RelationCachePort/RelationCacheWriteFailedError";
import {
  BUCKET,
  CONCEPT_ID,
  DASHBOARD_ID,
  DATASET_A,
  DATASET_B,
  makePublicCacheKey,
  makePublicCacheWrite,
  OTHER_DASHBOARD_ID,
  OTHER_SNAPSHOT_REVISION,
  PUBLIC_PRINCIPAL,
  SNAPSHOT_REVISION,
  USER_ID,
} from "@/clients/qetl/RelationCache/LocalPublicDatasetRelationCache/__tests__/LocalPublicDatasetRelationCache.fixtures";
import { LocalPublicDatasetRelationCache } from "@/clients/qetl/RelationCache/LocalPublicDatasetRelationCache/LocalPublicDatasetRelationCache";
import {
  AvaDexieVersionManager,
  CURRENT_AVA_DEXIE_VERSION,
} from "@/db/dexie/dexieVersions/dexieVersions";
import type { LocalPublicDataset } from "@/models/LocalPublicDataset/LocalPublicDataset";

const db = AvaDexieVersionManager.getVersion(CURRENT_AVA_DEXIE_VERSION);

beforeEach(async () => {
  await db.open();
  await db.LocalPublicDataset.clear();
});

afterAll(async () => {
  await db.delete();
});

describe("LocalPublicDatasetRelationCache.write", () => {
  it("overwrites the row when a new snapshotRevision downloads for the same dashboard and dataset", async () => {
    await LocalPublicDatasetRelationCache.write(
      makePublicCacheWrite({ payload: new Blob(["v1-bytes"]) }),
    );
    const newRevisionPrincipal = makePrincipalKeyFromPublicSession({
      bucket: BUCKET,
      dashboardId: DASHBOARD_ID,
      snapshotRevision: OTHER_SNAPSHOT_REVISION,
    });
    await LocalPublicDatasetRelationCache.write(
      makePublicCacheWrite({
        payload: new Blob(["v2-bytes"]),
        identity: { principal: newRevisionPrincipal },
      }),
    );

    const rows = await db.LocalPublicDataset.toArray();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.snapshotRevision).toBe(OTHER_SNAPSHOT_REVISION);

    const { hits: oldHits, misses: oldMisses } =
      await LocalPublicDatasetRelationCache.probe([makePublicCacheKey()]);
    expect(oldHits).toHaveLength(0);
    expect(oldMisses).toHaveLength(1);

    const { hits: newHits } = await LocalPublicDatasetRelationCache.probe([
      makePublicCacheKey({ principal: newRevisionPrincipal }),
    ]);
    expect(newHits).toHaveLength(1);
  });

  it("throws when asked to store a non-dataset relation", async () => {
    await expect(
      LocalPublicDatasetRelationCache.write(
        makePublicCacheWrite({
          identity: { relation: { kind: "concept", id: CONCEPT_ID } },
        }),
      ),
    ).rejects.toThrow(/dataset/);
  });

  it("throws when the identity's principal is not a public-session principal", async () => {
    const workspacePrincipal = makePrincipalKeyFromWorkspaceSession({
      workspaceId: DASHBOARD_ID,
      userId: USER_ID,
    });

    await expect(
      LocalPublicDatasetRelationCache.write(
        makePublicCacheWrite({ identity: { principal: workspacePrincipal } }),
      ),
    ).rejects.toThrow(/public-session principal/);
  });

  it("throws when the principal's snapshotRevision segment is not what the builder would emit, even though the prefix, segment count and bucket are otherwise valid", async () => {
    const unencodedRevisionPrincipal = `p:${BUCKET}:${DASHBOARD_ID}:a b`;

    await expect(
      LocalPublicDatasetRelationCache.write(
        makePublicCacheWrite({
          identity: { principal: unencodedRevisionPrincipal },
        }),
      ),
    ).rejects.toThrow(/public-session principal/);

    const rows = await db.LocalPublicDataset.toArray();
    expect(rows).toHaveLength(0);
  });

  it("accepts an ISO-8601 snapshotRevision, which is what the system actually mints", async () => {
    const isoRevision = "2026-08-14T00:00:00.000Z";
    const principal = makePrincipalKeyFromPublicSession({
      bucket: BUCKET,
      dashboardId: DASHBOARD_ID,
      snapshotRevision: isoRevision,
    });

    await LocalPublicDatasetRelationCache.write(
      makePublicCacheWrite({ identity: { principal } }),
    );

    const rows = await db.LocalPublicDataset.toArray();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.snapshotRevision).toBe(isoRevision);
  });

  it.each([1, 2])(
    "stores neither of two relations written together when check %i fails",
    async (failingCheck) => {
      const assertCurrent = vi.fn((): void => {
        if (assertCurrent.mock.calls.length === failingCheck) {
          throw new Error("The source changed");
        }
      });

      await expect(
        LocalPublicDatasetRelationCache.write(makePublicCacheWrite(), {
          ...makePublicCacheWrite({
            identity: { relation: { kind: "dataset", id: DATASET_B } },
          }),
          assertCurrent,
        }),
      ).rejects.toThrow("The source changed");

      expect(await db.LocalPublicDataset.toArray()).toEqual([]);
    },
  );

  it("retries once after a quota-exceeded failure and succeeds", async () => {
    let putCalls = 0;
    const originalPut = db.LocalPublicDataset.put.bind(db.LocalPublicDataset);
    const putSpy = vi
      .spyOn(db.LocalPublicDataset, "put")
      .mockImplementation((row) => {
        putCalls += 1;
        if (putCalls === 1) {
          throw new DOMException(
            "The quota has been exceeded.",
            "QuotaExceededError",
          );
        }
        return originalPut(row);
      });

    await LocalPublicDatasetRelationCache.write(makePublicCacheWrite());

    putSpy.mockRestore();
    expect(putCalls).toBe(2);
    const rows = await db.LocalPublicDataset.toArray();
    expect(rows).toHaveLength(1);
  });

  it("throws a typed RelationCacheWriteFailedError, carrying the original cause, when the retry also fails", async () => {
    const quotaError = new DOMException(
      "The quota has been exceeded.",
      "QuotaExceededError",
    );
    const putSpy = vi
      .spyOn(db.LocalPublicDataset, "put")
      .mockImplementation(() => {
        throw quotaError;
      });

    const failure = await LocalPublicDatasetRelationCache.write(
      makePublicCacheWrite(),
    ).catch((error: unknown) => {
      return error;
    });

    putSpy.mockRestore();
    expect(failure).toBeInstanceOf(RelationCacheWriteFailedError);
    const cause = (failure as RelationCacheWriteFailedError).cause as {
      name: string;
    };
    expect(cause.name).toBe("QuotaExceededError");
  });
});

describe("LocalPublicDatasetRelationCache.evict", () => {
  it("forgets the entry for the given relation and principal, leaving a different dashboard's entry for the same dataset untouched", async () => {
    await LocalPublicDatasetRelationCache.write(makePublicCacheWrite());
    const otherDashboardPrincipal = makePrincipalKeyFromPublicSession({
      bucket: BUCKET,
      dashboardId: OTHER_DASHBOARD_ID,
      snapshotRevision: SNAPSHOT_REVISION,
    });
    await LocalPublicDatasetRelationCache.write(
      makePublicCacheWrite({
        identity: { principal: otherDashboardPrincipal },
      }),
    );

    await LocalPublicDatasetRelationCache.evict(
      [{ kind: "dataset", id: DATASET_A }],
      PUBLIC_PRINCIPAL,
    );

    const survivors = await db.LocalPublicDataset.toArray();
    expect(survivors).toHaveLength(1);
    expect(survivors[0]!.dashboardId).toBe(OTHER_DASHBOARD_ID);
  });

  it("no-ops without throwing when the principal is not a public-session principal", async () => {
    await LocalPublicDatasetRelationCache.write(makePublicCacheWrite());
    const workspacePrincipal = makePrincipalKeyFromWorkspaceSession({
      workspaceId: DASHBOARD_ID,
      userId: USER_ID,
    });

    await expect(
      LocalPublicDatasetRelationCache.evict(
        [{ kind: "dataset", id: DATASET_A }],
        workspacePrincipal,
      ),
    ).resolves.toBeUndefined();

    const survivors = await db.LocalPublicDataset.toArray();
    expect(survivors).toHaveLength(1);
  });
});

describe("LocalPublicDatasetRelationCache.touch", () => {
  it("resolves without altering the stored row in any way", async () => {
    await LocalPublicDatasetRelationCache.write(makePublicCacheWrite());
    const [before] = await db.LocalPublicDataset.toArray();

    await LocalPublicDatasetRelationCache.touch("anything");

    const [after] = await db.LocalPublicDataset.toArray();
    expect(after).toEqual(before);
  });
});

describe("LocalPublicDatasetRelationCache.evictToBudget", () => {
  // Stubbing `toArray` keeps real Blob `.size` values intact under
  // fake-indexeddb's structured clone in jsdom.
  const OLDER_ROW: LocalPublicDataset.Read = {
    dashboardId: DASHBOARD_ID,
    datasetId: DATASET_A,
    bucket: BUCKET,
    snapshotRevision: SNAPSHOT_REVISION,
    parquetData: new Blob(["x".repeat(100)]),
    downloadedAt: new Date(1_000).toISOString(),
  };
  const NEWER_ROW: LocalPublicDataset.Read = {
    dashboardId: OTHER_DASHBOARD_ID,
    datasetId: DATASET_B,
    bucket: BUCKET,
    snapshotRevision: SNAPSHOT_REVISION,
    parquetData: new Blob(["y".repeat(100)]),
    downloadedAt: new Date(2_000).toISOString(),
  };

  it("evicts the least-recently-downloaded row first to respect the byte budget", async () => {
    const toArraySpy = vi
      .spyOn(db.LocalPublicDataset, "toArray")
      .mockResolvedValue([OLDER_ROW, NEWER_ROW]);
    const bulkDeleteSpy = vi
      .spyOn(db.LocalPublicDataset, "bulkDelete")
      .mockResolvedValue(undefined);

    await LocalPublicDatasetRelationCache.evictToBudget(150);

    expect(bulkDeleteSpy).toHaveBeenCalledTimes(1);
    expect(bulkDeleteSpy).toHaveBeenCalledWith([[DASHBOARD_ID, DATASET_A]]);
    toArraySpy.mockRestore();
    bulkDeleteSpy.mockRestore();
  });

  it("never evicts a row named in excludeIdentityKeys, even when it is the oldest and the budget demands eviction", async () => {
    const toArraySpy = vi
      .spyOn(db.LocalPublicDataset, "toArray")
      .mockResolvedValue([OLDER_ROW, NEWER_ROW]);
    const bulkDeleteSpy = vi
      .spyOn(db.LocalPublicDataset, "bulkDelete")
      .mockResolvedValue(undefined);
    const excludeIdentityKeys = new Set([`${DASHBOARD_ID}|${DATASET_A}`]);

    await LocalPublicDatasetRelationCache.evictToBudget(0, excludeIdentityKeys);

    expect(bulkDeleteSpy).toHaveBeenCalledTimes(1);
    expect(bulkDeleteSpy).toHaveBeenCalledWith([
      [OTHER_DASHBOARD_ID, DATASET_B],
    ]);
    toArraySpy.mockRestore();
    bulkDeleteSpy.mockRestore();
  });

  it("evicts nothing when stored bytes are already under budget", async () => {
    const toArraySpy = vi
      .spyOn(db.LocalPublicDataset, "toArray")
      .mockResolvedValue([OLDER_ROW]);
    const bulkDeleteSpy = vi
      .spyOn(db.LocalPublicDataset, "bulkDelete")
      .mockResolvedValue(undefined);

    await LocalPublicDatasetRelationCache.evictToBudget(1_000_000);

    expect(bulkDeleteSpy).not.toHaveBeenCalled();
    toArraySpy.mockRestore();
    bulkDeleteSpy.mockRestore();
  });
});
