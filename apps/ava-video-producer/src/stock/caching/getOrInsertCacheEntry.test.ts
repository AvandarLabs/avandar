import assert from "node:assert/strict";
import test from "node:test";
import { getOrInsertCacheEntry } from "./getOrInsertCacheEntry";

test("a miss creates and stores the value, and a hit reuses it", () => {
  const cache = new Map<string, number>();
  let numCreations = 0;
  const create = () => {
    numCreations += 1;
    return 7;
  };
  assert.equal(getOrInsertCacheEntry({ cache, key: "a", create }), 7);
  assert.equal(getOrInsertCacheEntry({ cache, key: "a", create }), 7);
  assert.equal(numCreations, 1);
  assert.equal(cache.get("a"), 7);
});

test("a weak map keyed by an object works the same way", () => {
  const cache = new WeakMap<object, string[]>();
  const key = {};
  const createList = (): string[] => {
    return [];
  };
  const created = getOrInsertCacheEntry({ cache, key, create: createList });
  assert.equal(
    getOrInsertCacheEntry({ cache, key, create: createList }),
    created,
  );
});
