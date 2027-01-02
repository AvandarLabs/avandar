// @vitest-environment happy-dom
import "fake-indexeddb/auto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { RelationCacheWriteFailedError } from "$/models/relations/RelationCachePort/RelationCacheWriteFailedError";
import {
  DATASET_A,
  DATASET_B,
  makeWorkspaceCacheKey,
  makeWorkspaceCacheWrite,
  WORKSPACE_PRINCIPAL,
} from "@/clients/qetl/RelationCache/DexieRelationCache/__tests__/DexieRelationCache.fixtures";
import { DexieRelationCache } from "@/clients/qetl/RelationCache/DexieRelationCache/DexieRelationCache";
import {
  AvaDexieVersionManager,
  CURRENT_AVA_DEXIE_VERSION,
} from "@/db/dexie/dexieVersions/dexieVersions";

const db = AvaDexieVersionManager.getVersion(CURRENT_AVA_DEXIE_VERSION);

beforeEach(async () => {
  await db.open();
  await db.RelationCacheEntry.clear();
  await db.RelationCachePayload.clear();
});

afterAll(async () => {
  await db.delete();
});

describe("DexieRelationCache.write", () => {
  it("is idempotent on identityKey: writing the same identity twice leaves one row", async () => {
    await DexieRelationCache.write(makeWorkspaceCacheWrite({ columns: ["a"] }));
    await DexieRelationCache.write(makeWorkspaceCacheWrite({ columns: ["a"] }));

    const rows = await db.RelationCacheEntry.where("tableName")
      .equals(DATASET_A)
      .toArray();
    expect(rows).toHaveLength(1);
  });

  it("grows monotonically: a wider write for the same identity replaces columns rather than adding a row", async () => {
    await DexieRelationCache.write(makeWorkspaceCacheWrite({ columns: ["a"] }));
    await DexieRelationCache.write(
      makeWorkspaceCacheWrite({ columns: ["a", "b"] }),
    );

    const rows = await db.RelationCacheEntry.where("tableName")
      .equals(DATASET_A)
      .and((row) => {
        return row.principalKey === WORKSPACE_PRINCIPAL;
      })
      .toArray();

    expect(rows).toHaveLength(1);
    expect(rows[0]!.columns).toEqual(["a", "b"]);
  });

  it("supersedes a sibling entry for the same principal and relation when the definition changes", async () => {
    await DexieRelationCache.write(
      makeWorkspaceCacheWrite({
        identity: { definition: { kind: "virtual-sql", text: "select 1" } },
      }),
    );
    await DexieRelationCache.write(
      makeWorkspaceCacheWrite({
        identity: { definition: { kind: "virtual-sql", text: "select 2" } },
      }),
    );

    const rows = await db.RelationCacheEntry.where("tableName")
      .equals(DATASET_A)
      .and((row) => {
        return row.principalKey === WORKSPACE_PRINCIPAL;
      })
      .toArray();

    expect(rows).toHaveLength(1);

    const payloadRows = await db.RelationCachePayload.toArray();
    expect(payloadRows).toHaveLength(1);
    expect(payloadRows[0]!.identityKey).toBe(rows[0]!.identityKey);
  });

  it("supersedes the previous entry when only the source version changes, so two rows can never both satisfy the lookup", async () => {
    await DexieRelationCache.write(
      makeWorkspaceCacheWrite({
        identity: { sourceVersion: "v1" },
        payload: new Blob(["v1-bytes"]),
      }),
    );
    await DexieRelationCache.write(
      makeWorkspaceCacheWrite({
        identity: { sourceVersion: "v2" },
        payload: new Blob(["v2-bytes"]),
      }),
    );

    const rows = await db.RelationCacheEntry.where("tableName")
      .equals(DATASET_A)
      .and((row) => {
        return row.principalKey === WORKSPACE_PRINCIPAL;
      })
      .toArray();

    expect(rows).toHaveLength(1);
    expect(rows[0]!.sourceVersion).toBe("v2");

    const payloadRows = await db.RelationCachePayload.toArray();
    expect(payloadRows).toHaveLength(1);
    expect(payloadRows[0]!.identityKey).toBe(rows[0]!.identityKey);

    const { hits } = await DexieRelationCache.probe([makeWorkspaceCacheKey()]);
    expect(hits).toHaveLength(1);
    expect(hits[0]!.entry.identityKey).toBe(rows[0]!.identityKey);
    expect(hits[0]!.entry.sourceVersion).toBe("v2");
  });

  it("never leaves an entry without its payload", async () => {
    await DexieRelationCache.write(makeWorkspaceCacheWrite());

    const [entries, payloads] = await Promise.all([
      db.RelationCacheEntry.toArray(),
      db.RelationCachePayload.toArray(),
    ]);
    expect(entries).toHaveLength(1);
    expect(payloads).toHaveLength(1);
    expect(payloads[0]!.identityKey).toBe(entries[0]!.identityKey);
  });
});

describe("DexieRelationCache.write quota handling", () => {
  it("retries once after a quota-exceeded failure and succeeds", async () => {
    let putCalls = 0;
    const originalPut = db.RelationCacheEntry.put.bind(db.RelationCacheEntry);
    const putSpy = vi
      .spyOn(db.RelationCacheEntry, "put")
      .mockImplementation((entry) => {
        putCalls += 1;
        if (putCalls === 1) {
          throw new DOMException(
            "The quota has been exceeded.",
            "QuotaExceededError",
          );
        }
        return originalPut(entry);
      });

    await DexieRelationCache.write(makeWorkspaceCacheWrite());

    putSpy.mockRestore();
    expect(putCalls).toBe(2);
    const rows = await db.RelationCacheEntry.toArray();
    expect(rows).toHaveLength(1);
  });

  it("stores both relations written together after the second exceeds the quota once", async () => {
    let hasFailed = false;
    const originalPut = db.RelationCacheEntry.put.bind(db.RelationCacheEntry);
    const putSpy = vi
      .spyOn(db.RelationCacheEntry, "put")
      .mockImplementation((entry) => {
        if (entry.tableName === DATASET_B && !hasFailed) {
          hasFailed = true;
          throw new DOMException(
            "The quota has been exceeded.",
            "QuotaExceededError",
          );
        }
        return originalPut(entry);
      });

    await DexieRelationCache.write(
      makeWorkspaceCacheWrite(),
      makeWorkspaceCacheWrite({
        identity: { relation: { kind: "dataset", id: DATASET_B } },
      }),
    );

    putSpy.mockRestore();
    expect(hasFailed).toBe(true);
    const rows = await db.RelationCacheEntry.orderBy("tableName").toArray();
    expect(
      rows.map(({ tableName }) => {
        return tableName;
      }),
    ).toEqual([DATASET_A, DATASET_B]);
  });

  it("throws a typed RelationCacheWriteFailedError, carrying the original cause, when the retry also fails", async () => {
    const quotaError = new DOMException(
      "The quota has been exceeded.",
      "QuotaExceededError",
    );
    const putSpy = vi
      .spyOn(db.RelationCacheEntry, "put")
      .mockImplementation(() => {
        throw quotaError;
      });

    const failure = await DexieRelationCache.write(
      makeWorkspaceCacheWrite(),
    ).catch((error: unknown) => {
      return error;
    });

    putSpy.mockRestore();
    expect(failure).toBeInstanceOf(RelationCacheWriteFailedError);
    const cause = (failure as RelationCacheWriteFailedError).cause as {
      name: string;
      inner: unknown;
    };
    expect(cause.name).toBe("QuotaExceededError");
    expect(cause.inner).toBe(quotaError);
  });

  it("propagates an eviction-infrastructure failure during the quota retry as-is, without wrapping it as RelationCacheWriteFailedError", async () => {
    const quotaError = new DOMException(
      "The quota has been exceeded.",
      "QuotaExceededError",
    );
    const putSpy = vi
      .spyOn(db.RelationCacheEntry, "put")
      .mockImplementation(() => {
        throw quotaError;
      });
    const evictionFault = new Error("boom: eviction scan failed");
    const orderBySpy = vi
      .spyOn(db.RelationCacheEntry, "orderBy")
      .mockImplementation(() => {
        throw evictionFault;
      });

    const failure = await DexieRelationCache.write(
      makeWorkspaceCacheWrite(),
    ).catch((error: unknown) => {
      return error;
    });

    putSpy.mockRestore();
    orderBySpy.mockRestore();
    expect(failure).toBe(evictionFault);
    expect(failure).not.toBeInstanceOf(RelationCacheWriteFailedError);
  });

  it("propagates a non-quota failure as-is, without attempting eviction", async () => {
    const genuineFault = new Error("boom: corrupted index");
    const putSpy = vi
      .spyOn(db.RelationCacheEntry, "put")
      .mockImplementation(() => {
        throw genuineFault;
      });
    const orderBySpy = vi.spyOn(db.RelationCacheEntry, "orderBy");

    await expect(
      DexieRelationCache.write(makeWorkspaceCacheWrite()),
    ).rejects.toBe(genuineFault);
    expect(orderBySpy).not.toHaveBeenCalled();

    putSpy.mockRestore();
    orderBySpy.mockRestore();
  });
});
