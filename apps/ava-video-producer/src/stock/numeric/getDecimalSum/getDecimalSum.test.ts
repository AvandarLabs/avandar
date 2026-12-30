import assert from "node:assert/strict";
import test from "node:test";
import { getDecimalSum } from "./getDecimalSum";

test("a sum of decimals has no binary traces", () => {
  assert.equal(getDecimalSum([0.1, 0.2]), 0.3);
});

test("amounts that cancel out leave exactly nothing", () => {
  assert.equal(getDecimalSum([0.3, -0.1, -0.2]), 0);
});

test("amounts of very different sizes keep all of their digits", () => {
  assert.equal(getDecimalSum([1e21, 0.5, -1e21]), 0.5);
});

test("the sum of no amounts is 0", () => {
  assert.equal(getDecimalSum([]), 0);
});
