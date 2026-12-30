import assert from "node:assert/strict";
import test from "node:test";
import { mixPoints } from "./mixPoints";

const WAY = { from: { x: 10, y: 40 }, to: { x: 30, y: 0 } };

test("both ends of the way are the points themselves", () => {
  assert.deepEqual(mixPoints({ t: 0, ...WAY }), WAY.from);
  assert.deepEqual(mixPoints({ t: 1, ...WAY }), WAY.to);
});

test("each axis moves by the same share", () => {
  assert.deepEqual(mixPoints({ t: 0.25, ...WAY }), { x: 15, y: 30 });
});

test("a share past the end goes on in the same direction", () => {
  assert.deepEqual(mixPoints({ t: 1.5, ...WAY }), { x: 40, y: -20 });
});
