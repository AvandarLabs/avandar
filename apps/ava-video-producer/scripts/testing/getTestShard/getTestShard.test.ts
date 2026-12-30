import assert from "node:assert/strict";
import test from "node:test";
import { getTestShard } from "./getTestShard";

const ITEMS = ["a", "b", "c", "d", "e"];
function getCost(): number {
  return 1;
}

test("the shards together hold every item once", () => {
  const shards = ["1/3", "2/3", "3/3"].map((shard) => {
    return getTestShard({ items: ITEMS, getCost, shard });
  });
  assert.deepEqual(shards, [["a", "d"], ["b", "e"], ["c"]]);
  assert.deepEqual(
    getTestShard({ items: ITEMS, getCost, shard: "1/1" }),
    ITEMS,
  );
  assert.deepEqual(
    getTestShard({ items: ITEMS, getCost, shard: undefined }),
    ITEMS,
  );
});

test("an invalid shard fails instead of running nothing", () => {
  ["", "0/3", "3/2", "x/4", "2/4x", "1/0"].forEach((shard) => {
    assert.throws(() => {
      getTestShard({ items: ITEMS, getCost, shard });
    }, /Invalid producer test shard/);
  });
});

test("a slow item gets a shard with less of the rest", () => {
  const costs: Readonly<Record<string, number>> = { d: 4 };
  const shards = ["1/2", "2/2"].map((shard) => {
    return getTestShard({
      items: ITEMS,
      shard,
      getCost: (item) => {
        return costs[item] ?? 1;
      },
    });
  });
  assert.deepEqual(shards, [["d"], ["a", "b", "c", "e"]]);
});
