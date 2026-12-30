import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { getTestCost, SLOW_TEST_FILES } from "./getTestCost";

test("files cost what the slow list says, and the others alike", () => {
  const [slowFile, seconds] = Object.entries(SLOW_TEST_FILES)[0];
  const one = getTestCost(["a.test.ts"]);
  assert.ok(one > 0 && one < seconds);
  assert.equal(getTestCost(["a.test.ts", "b.test.ts"]), 2 * one);
  assert.equal(getTestCost([slowFile, "a.test.ts"]), seconds + one);
});

test("the slow list names only files that exist", () => {
  assert.deepEqual(
    Object.keys(SLOW_TEST_FILES).filter((file) => {
      return !existsSync(file);
    }),
    [],
  );
});
