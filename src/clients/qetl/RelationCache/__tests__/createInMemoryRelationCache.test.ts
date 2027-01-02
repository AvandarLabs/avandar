/**
 * Pins in-memory cache superset reuse (subset hits, wider misses with
 * growFrom) and that relations written together are stored all or none.
 */

import { describe, expect, it, vi } from "vitest";
import { createInMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { RelationCacheKey } from "$/models/relations/RelationCacheKey/RelationCacheKey.types";
import type { RelationCacheWrite } from "$/models/relations/RelationCachePort/RelationCachePort.types";

const DATASET_ID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa" as Dataset.Id;
const OTHER_DATASET_ID = "aaaaaaaa-2222-4222-8222-aaaaaaaaaaaa" as Dataset.Id;
const PRINCIPAL_KEY = "w:11111111-1111-4111-8111-111111111111:user";

function _makeWrite(
  columns: readonly string[] | "all" = ["a", "b"],
): RelationCacheWrite {
  return {
    payload: new Blob(["parquet-bytes"]),
    staleAt: undefined,
    columns,
    identity: {
      principal: PRINCIPAL_KEY,
      relation: { kind: "dataset", id: DATASET_ID },
      definition: undefined,
      sourceVersion: undefined,
    },
  };
}

function _makeKey(overrides: Partial<RelationCacheKey> = {}): RelationCacheKey {
  return {
    principal: PRINCIPAL_KEY,
    relation: { kind: "dataset", id: DATASET_ID },
    definition: undefined,
    sourceVersion: undefined,
    columns: ["a"],
    ...overrides,
  };
}

function _makeWritesOfBoth(rows: string): RelationCacheWrite[] {
  return [DATASET_ID, OTHER_DATASET_ID].map((id) => {
    const write = _makeWrite();
    return {
      ...write,
      payload: new Blob([rows]),
      identity: { ...write.identity, relation: { kind: "dataset", id } },
    };
  });
}

describe("createInMemoryRelationCache relations written together", () => {
  it.each([1, 2])(
    "keeps the prior rows of both when check %i fails",
    async (failingCheck) => {
      const cache = createInMemoryRelationCache();
      await cache.write(..._makeWritesOfBoth("prior"));
      const assertCurrent = vi.fn((): void => {
        if (assertCurrent.mock.calls.length === failingCheck) {
          throw new Error("The source changed");
        }
      });
      const [first, second] = _makeWritesOfBoth("obsolete");

      await expect(
        cache.write(first!, { ...second!, assertCurrent }),
      ).rejects.toThrow("The source changed");

      const { hits } = await cache.probe(
        [DATASET_ID, OTHER_DATASET_ID].map((id) => {
          return _makeKey({ relation: { kind: "dataset", id } });
        }),
      );
      const rows = await Promise.all(
        hits.map(async ({ entry }) => {
          return await (await cache.readPayload(entry))?.text();
        }),
      );
      expect(rows).toEqual(["prior", "prior"]);
    },
  );
});

describe("createInMemoryRelationCache column coverage", () => {
  it("serves a subset of a cached finite set", async () => {
    const cache = createInMemoryRelationCache();
    await cache.write(_makeWrite(["a", "b"]));
    const { hits, misses } = await cache.probe([_makeKey({ columns: ["a"] })]);
    expect(hits).toHaveLength(1);
    expect(misses).toHaveLength(0);
  });

  it("misses a wider request and offers growFrom", async () => {
    const cache = createInMemoryRelationCache();
    await cache.write(_makeWrite(["a"]));
    const { hits, misses } = await cache.probe([
      _makeKey({ columns: ["a", "b"] }),
    ]);
    expect(hits).toHaveLength(0);
    expect(misses[0]?.growFrom?.columns).toEqual(["a"]);
  });

  it("serves any request from a cached 'all' entry", async () => {
    const cache = createInMemoryRelationCache();
    await cache.write(_makeWrite("all"));
    const { hits } = await cache.probe([_makeKey({ columns: ["a"] })]);
    expect(hits).toHaveLength(1);
  });
});
