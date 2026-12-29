// @vitest-environment happy-dom
import "fake-indexeddb/auto";
import { Dexie } from "dexie";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DATASET_A,
  DATASET_B,
  makeWorkspaceCacheKey,
  makeWorkspaceCacheWrite,
} from "@/clients/qetl/RelationCache/DexieRelationCache/__tests__/DexieRelationCache.fixtures";
import { DexieRelationCache } from "@/clients/qetl/RelationCache/DexieRelationCache/DexieRelationCache";
import {
  AvaDexieVersionManager,
  CURRENT_AVA_DEXIE_VERSION,
} from "@/db/dexie/dexieVersions/dexieVersions";
import type { Concept } from "$/models/ontology/Concept/Concept";

const db = AvaDexieVersionManager.getVersion(CURRENT_AVA_DEXIE_VERSION);

beforeEach(async () => {
  await db.open();
  await db.RelationCacheEntry.clear();
  await db.RelationCachePayload.clear();
});

afterAll(async () => {
  await db.delete();
});

describe("DexieRelationCache.probe batching and isolation", () => {
  it("partitions a mixed batch so every key lands in exactly one of hits or misses, with no drops or duplicates", async () => {
    // A: hit. B: a growable miss (narrower cached columns). C: a plain miss
    // (nothing cached for this relation at all).
    await DexieRelationCache.write(
      makeWorkspaceCacheWrite({
        identity: { relation: { kind: "dataset", id: DATASET_A } },
        columns: ["a", "b"],
      }),
    );
    await DexieRelationCache.write(
      makeWorkspaceCacheWrite({
        identity: { relation: { kind: "dataset", id: DATASET_B } },
        columns: ["x"],
      }),
    );
    const hitKey = makeWorkspaceCacheKey({
      relation: { kind: "dataset", id: DATASET_A },
      columns: ["a"],
    });
    const growableMissKey = makeWorkspaceCacheKey({
      relation: { kind: "dataset", id: DATASET_B },
      columns: ["x", "y"],
    });
    const plainMissKey = makeWorkspaceCacheKey({
      relation: {
        kind: "concept",
        id: "77777777-8888-4999-8aaa-bbbbbbbbbbbb" as Concept.Id,
      },
    });
    const keys = [hitKey, growableMissKey, plainMissKey];

    const { hits, misses } = await DexieRelationCache.probe(keys);

    expect(hits.length + misses.length).toBe(keys.length);
    const returnedKeys = new Set([
      ...hits.map((hit) => {
        return hit.key;
      }),
      ...misses.map((miss) => {
        return miss.key;
      }),
    ]);
    expect(returnedKeys).toEqual(new Set(keys));
    expect(
      hits.map((hit) => {
        return hit.key;
      }),
    ).toEqual([hitKey]);
    expect(
      misses.map((miss) => {
        return miss.key;
      }),
    ).toEqual(expect.arrayContaining([growableMissKey, plainMissKey]));
    const growableMiss = misses.find((miss) => {
      return miss.key === growableMissKey;
    });
    const plainMiss = misses.find((miss) => {
      return miss.key === plainMissKey;
    });
    expect(growableMiss!.growFrom).toBeDefined();
    expect(plainMiss!.growFrom).toBeUndefined();
  });

  it("never puts growFrom on a hit", async () => {
    await DexieRelationCache.write(
      makeWorkspaceCacheWrite({ columns: ["a", "b"] }),
    );

    const { hits } = await DexieRelationCache.probe([
      makeWorkspaceCacheKey({ columns: ["a"] }),
    ]);

    expect(hits).toHaveLength(1);
    expect(hits[0]).not.toHaveProperty("growFrom");
  });

  it("returns the full RelationCacheEntry as growFrom, including identityKey and byteSize", async () => {
    await DexieRelationCache.write(
      makeWorkspaceCacheWrite({
        columns: ["a"],
        payload: new Blob(["x".repeat(50)]),
      }),
    );

    const { misses } = await DexieRelationCache.probe([
      makeWorkspaceCacheKey({ columns: ["a", "b"] }),
    ]);

    const growFrom = misses[0]!.growFrom!;
    expect(growFrom.identityKey).toBeDefined();
    expect(growFrom.byteSize).toBe(50);
    expect(growFrom.lastQueriedAt).toBeDefined();
    expect(growFrom).not.toHaveProperty("parquetBlob");
  });

  it("throws when more than one entry could serve as growFrom for the same principal and table", async () => {
    await DexieRelationCache.write(makeWorkspaceCacheWrite({ columns: ["a"] }));
    const [existing] = await db.RelationCacheEntry.toArray();
    await db.RelationCacheEntry.put({
      ...existing!,
      identityKey: `${existing!.identityKey}-duplicate`,
    });

    await expect(
      DexieRelationCache.probe([
        makeWorkspaceCacheKey({ columns: ["a", "b"] }),
      ]),
    ).rejects.toThrow(/§6.2/);
  });

  it("never reads a RelationCachePayload row while probing", async () => {
    await DexieRelationCache.write(makeWorkspaceCacheWrite({ columns: ["a"] }));

    const payloadGet = vi.spyOn(db.RelationCachePayload, "get");
    const payloadToArray = vi.spyOn(db.RelationCachePayload, "toArray");

    await DexieRelationCache.probe([
      makeWorkspaceCacheKey({ columns: ["a"] }),
      makeWorkspaceCacheKey({ columns: ["a", "b"] }),
    ]);

    expect(payloadGet).not.toHaveBeenCalled();
    expect(payloadToArray).not.toHaveBeenCalled();

    payloadGet.mockRestore();
    payloadToArray.mockRestore();
  });

  it("reads its candidates and stamps hits inside one transaction, so a write or evict can never land between them", async () => {
    // `.where()` is called twice inside `probe` - once for the candidate read,
    // once for the `.modify()` stamp - and both calls must see the same live
    // transaction.
    await DexieRelationCache.write(
      makeWorkspaceCacheWrite({ columns: ["a", "b"] }),
    );

    const transactionsSeen: unknown[] = [];
    const originalWhere = db.RelationCacheEntry.where.bind(
      db.RelationCacheEntry,
    );
    const whereSpy = vi
      .spyOn(db.RelationCacheEntry, "where")
      .mockImplementation((index) => {
        transactionsSeen.push(Dexie.currentTransaction);
        return originalWhere(index);
      });

    await DexieRelationCache.probe([makeWorkspaceCacheKey({ columns: ["a"] })]);

    whereSpy.mockRestore();

    expect(transactionsSeen).toHaveLength(2);
    transactionsSeen.forEach((transaction) => {
      expect(transaction).toBeTruthy();
    });
    expect(new Set(transactionsSeen).size).toBe(1);
  });
});

describe("DexieRelationCache.touch", () => {
  it("updates lastQueriedAt without rewriting the payload table", async () => {
    await DexieRelationCache.write(makeWorkspaceCacheWrite());
    const [before] = await db.RelationCacheEntry.toArray();

    const payloadPut = vi.spyOn(db.RelationCachePayload, "put");
    await DexieRelationCache.touch(before!.identityKey);
    expect(payloadPut).not.toHaveBeenCalled();
    payloadPut.mockRestore();

    const [after] = await db.RelationCacheEntry.toArray();
    expect(after!.lastQueriedAt).toBeGreaterThanOrEqual(before!.lastQueriedAt);
  });
});
