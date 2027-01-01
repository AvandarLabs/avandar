import assert from "node:assert/strict";
import test from "node:test";
import { freezeDeep } from "./freezeDeep";

test("changing a nested part of a frozen value throws", () => {
  const value = freezeDeep({ lines: [{ x: 1 }] });
  assert.throws(() => {
    value.lines[0].x = 2;
  }, TypeError);
  assert.throws(() => {
    value.lines.push({ x: 3 });
  }, TypeError);
  assert.deepEqual(value, { lines: [{ x: 1 }] });
});
