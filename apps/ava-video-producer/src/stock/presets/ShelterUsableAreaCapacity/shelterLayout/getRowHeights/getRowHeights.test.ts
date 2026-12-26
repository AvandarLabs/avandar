import assert from "node:assert/strict";
import test from "node:test";
import { getRowHeights } from "./getRowHeights";

test("rows that need little are all equally high", () => {
  assert.deepEqual(
    getRowHeights({ needs: [30, 10, 10, 20, 20], height: 300 }),
    [60, 60, 60, 60, 60],
  );
});

test("a row that needs more gets just that, and the others share the rest", () => {
  assert.deepEqual(
    getRowHeights({ needs: [100, 10, 55, 20, 20], height: 300 }),
    [100, 145 / 3, 55, 145 / 3, 145 / 3],
  );
});

test("rows that need too much all get what they need", () => {
  assert.deepEqual(getRowHeights({ needs: [80, 90], height: 100 }), [80, 90]);
});
