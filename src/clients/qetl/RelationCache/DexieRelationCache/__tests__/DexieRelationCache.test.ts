// @vitest-environment happy-dom
import "fake-indexeddb/auto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { DexieRelationCache } from "@/clients/qetl/RelationCache/DexieRelationCache/DexieRelationCache";
import {
  makeWorkspaceCacheKey,
  makeWorkspaceCacheWrite,
  OTHER_WORKSPACE_PRINCIPAL,
  PUBLIC_PRINCIPAL,
  WORKSPACE_PRINCIPAL,
} from "@/clients/qetl/RelationCache/DexieRelationCache/__tests__/DexieRelationCache.fixtures";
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

describe("DexieRelationCache.probe", () => {
  it("hits for exactly the columns that were written", async () => {
    await DexieRelationCache.write(
      makeWorkspaceCacheWrite({ columns: ["a", "b"] }),
    );

    const { hits, misses } = await DexieRelationCache.probe([
      makeWorkspaceCacheKey({ columns: ["a", "b"] }),
    ]);

    expect(misses).toHaveLength(0);
    expect(hits).toHaveLength(1);
    const payload = await DexieRelationCache.readPayload(hits[0]!.entry);
    expect(payload).toBeDefined();
  });

  it("hits for a subset of the cached columns", async () => {
    await DexieRelationCache.write(
      makeWorkspaceCacheWrite({ columns: ["a", "b", "c"] }),
    );

    const { hits, misses } = await DexieRelationCache.probe([
      makeWorkspaceCacheKey({ columns: ["a"] }),
    ]);

    expect(hits).toHaveLength(1);
    expect(misses).toHaveLength(0);
  });

  it("misses for a superset of the cached columns, offering the cached entry as growFrom", async () => {
    await DexieRelationCache.write(makeWorkspaceCacheWrite({ columns: ["a"] }));

    const { hits, misses } = await DexieRelationCache.probe([
      makeWorkspaceCacheKey({ columns: ["a", "b"] }),
    ]);

    expect(hits).toHaveLength(0);
    expect(misses).toHaveLength(1);
    expect(misses[0]!.growFrom).toBeDefined();
    expect(misses[0]!.growFrom!.columns).toEqual(["a"]);
  });

  it("serves any request once the cached columns are 'all'", async () => {
    await DexieRelationCache.write(makeWorkspaceCacheWrite({ columns: "all" }));

    const { hits } = await DexieRelationCache.probe([
      makeWorkspaceCacheKey({ columns: ["a", "b", "c"] }),
    ]);

    expect(hits).toHaveLength(1);
    expect(hits[0]!.entry.columns).toBe("all");
  });

  it("misses a request for 'all' against a finite cached set, offering the cached entry as growFrom", async () => {
    await DexieRelationCache.write(
      makeWorkspaceCacheWrite({ columns: ["a", "b"] }),
    );

    const { hits, misses } = await DexieRelationCache.probe([
      makeWorkspaceCacheKey({ columns: "all" }),
    ]);

    expect(hits).toHaveLength(0);
    expect(misses).toHaveLength(1);
    expect(misses[0]!.growFrom).toBeDefined();
  });

  it("compares column names case-sensitively, offering the cached entry as growFrom", async () => {
    await DexieRelationCache.write(makeWorkspaceCacheWrite({ columns: ["A"] }));

    const { hits, misses } = await DexieRelationCache.probe([
      makeWorkspaceCacheKey({ columns: ["a"] }),
    ]);

    expect(hits).toHaveLength(0);
    expect(misses).toHaveLength(1);
    expect(misses[0]!.growFrom).toBeDefined();
  });

  it("never serves a different workspace principal over the same relation, and offers no growFrom", async () => {
    await DexieRelationCache.write(makeWorkspaceCacheWrite());

    const { hits, misses } = await DexieRelationCache.probe([
      makeWorkspaceCacheKey({ principal: OTHER_WORKSPACE_PRINCIPAL }),
    ]);

    expect(hits).toHaveLength(0);
    expect(misses).toHaveLength(1);
    expect(misses[0]!.growFrom).toBeUndefined();
  });

  it("never serves a public principal from a workspace-cached entry over the same relation and definition", async () => {
    await DexieRelationCache.write(makeWorkspaceCacheWrite({ columns: "all" }));

    const { hits, misses } = await DexieRelationCache.probe([
      makeWorkspaceCacheKey({ principal: PUBLIC_PRINCIPAL, columns: "all" }),
    ]);

    expect(hits).toHaveLength(0);
    expect(misses[0]!.growFrom).toBeUndefined();
  });

  it("never serves a workspace principal from a public-cached entry over the same relation and definition", async () => {
    await DexieRelationCache.write(
      makeWorkspaceCacheWrite({
        columns: "all",
        identity: { principal: PUBLIC_PRINCIPAL },
      }),
    );

    const { hits, misses } = await DexieRelationCache.probe([
      makeWorkspaceCacheKey({ principal: WORKSPACE_PRINCIPAL, columns: "all" }),
    ]);

    expect(hits).toHaveLength(0);
    expect(misses[0]!.growFrom).toBeUndefined();
  });

  it("misses once the definition changes, including a reformat that only changes whitespace, with no growFrom offered", async () => {
    await DexieRelationCache.write(
      makeWorkspaceCacheWrite({
        identity: {
          definition: { kind: "virtual-sql", text: "select * from t" },
        },
      }),
    );

    const { hits, misses } = await DexieRelationCache.probe([
      makeWorkspaceCacheKey({
        definition: { kind: "virtual-sql", text: "select *  from t" },
      }),
    ]);

    expect(hits).toHaveLength(0);
    expect(misses[0]!.growFrom).toBeUndefined();
  });

  it("still hits when the source version differs, because version is never matched at probe", async () => {
    await DexieRelationCache.write(
      makeWorkspaceCacheWrite({ identity: { sourceVersion: "v1" } }),
    );

    const { hits } = await DexieRelationCache.probe([
      makeWorkspaceCacheKey({ sourceVersion: "v2" }),
    ]);

    expect(hits).toHaveLength(1);
  });

  it("does not serve an entry once its stale-at time is reached", async () => {
    await DexieRelationCache.write(makeWorkspaceCacheWrite());
    const [written] = await db.RelationCacheEntry.toArray();
    await db.RelationCacheEntry.update(written!.identityKey, {
      staleAt: Date.now(),
    });

    const { hits } = await DexieRelationCache.probe([makeWorkspaceCacheKey()]);

    expect(hits).toHaveLength(0);
  });

  it("serves a live source's entry until its stale-at time", async () => {
    await DexieRelationCache.write(
      makeWorkspaceCacheWrite({ staleAt: Date.now() + 60_000 }),
    );

    const { hits } = await DexieRelationCache.probe([makeWorkspaceCacheKey()]);

    expect(hits).toHaveLength(1);
  });

  it("stops serving a live source's entry once its stale-at time has passed, so the source is acquired again", async () => {
    await DexieRelationCache.write(
      makeWorkspaceCacheWrite({ staleAt: Date.now() - 1 }),
    );

    const { hits } = await DexieRelationCache.probe([makeWorkspaceCacheKey()]);

    expect(hits).toHaveLength(0);
  });

  it("does not offer a stale narrower entry as growFrom, since its rows are the ones being replaced", async () => {
    await DexieRelationCache.write(
      makeWorkspaceCacheWrite({ columns: ["a"], staleAt: Date.now() - 1 }),
    );

    const { misses } = await DexieRelationCache.probe([
      makeWorkspaceCacheKey({ columns: ["a", "b"] }),
    ]);

    expect(misses[0]!.growFrom).toBeUndefined();
  });

  it("offers a narrower entry as growFrom until its stale-at time", async () => {
    await DexieRelationCache.write(
      makeWorkspaceCacheWrite({ columns: ["a"], staleAt: Date.now() + 60_000 }),
    );

    const { misses } = await DexieRelationCache.probe([
      makeWorkspaceCacheKey({ columns: ["a", "b"] }),
    ]);

    expect(misses[0]!.growFrom?.columns).toEqual(["a"]);
  });

  it("keeps serving a stale entry while offline, since stale rows beat none when the source cannot be reached", async () => {
    await DexieRelationCache.write(
      makeWorkspaceCacheWrite({ staleAt: Date.now() - 1 }),
    );
    const onLineSpy = vi
      .spyOn(navigator, "onLine", "get")
      .mockReturnValue(false);

    try {
      const { hits } = await DexieRelationCache.probe([
        makeWorkspaceCacheKey(),
      ]);
      expect(hits).toHaveLength(1);
    } finally {
      onLineSpy.mockRestore();
    }
  });
});
