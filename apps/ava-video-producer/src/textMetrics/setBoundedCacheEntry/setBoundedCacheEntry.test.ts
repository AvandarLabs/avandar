import assert from "node:assert/strict";
import test from "node:test";
import { setBoundedCacheEntry } from "./setBoundedCacheEntry";

test("a full cache drops its oldest entry for a new one", () => {
  const cache = new Map([
    ["a", 1],
    ["b", 2],
  ]);
  setBoundedCacheEntry({ cache, key: "c", value: 3, maxEntries: 2 });
  assert.deepEqual(
    [...cache],
    [
      ["b", 2],
      ["c", 3],
    ],
  );
});

test("a full cache keeps every entry when a known key is stored again", () => {
  const cache = new Map([
    ["a", 1],
    ["b", 2],
  ]);
  setBoundedCacheEntry({ cache, key: "b", value: 5, maxEntries: 2 });
  assert.deepEqual(
    [...cache],
    [
      ["a", 1],
      ["b", 5],
    ],
  );
});
