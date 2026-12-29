import assert from "node:assert/strict";
import test from "node:test";
import {
  getLineFromPath,
  getLineLength,
  getLineUntil,
} from "./lineLengthHelpers";

test("straight pieces keep their corners", () => {
  const line = getLineFromPath("M 0 0 L 30 0 L 30 40");
  assert.deepEqual(line, [
    { x: 0, y: 0 },
    { x: 30, y: 0 },
    { x: 30, y: 40 },
  ]);
  assert.equal(getLineLength(line), 70);
});

test("a curve becomes close points on a quarter circle", () => {
  const near = 100 * 0.5523;
  const line = getLineFromPath(`M 0 0 C ${near} 0 100 ${100 - near} 100 100`);
  line.forEach(({ x, y }) => {
    assert.ok(Math.abs(Math.hypot(x, y - 100) - 100) < 0.1, `${x}, ${y}`);
  });
  assert.ok(Math.abs(getLineLength(line) - 50 * Math.PI) < 0.5);
  line.slice(1).forEach(({ x, y }, index) => {
    const step = Math.hypot(x - line[index].x, y - line[index].y);
    assert.ok(step > 0 && step <= 3, `a step of ${step}`);
  });
});

test("a piece that is drawn twice counts once, and the pieces join", () => {
  // Two pieces, each drawn twice from a start of its own.
  const line = getLineFromPath(
    [
      "M 0 0 C 10 1 20 1 30 0",
      "M 1 1 C 10 -1 20 -1 29 1",
      "M 31 1 C 31 10 31 20 30 40",
      "M 29 0 C 29 10 29 20 31 41",
    ].join(" "),
  );
  assert.deepEqual(line[0], { x: 0, y: 0 });
  assert.deepEqual(line.at(-1), { x: 30, y: 40 });
  assert.ok(getLineLength(line) < 75, "the second strokes are left out");
  line.slice(1).forEach(({ x, y }, index) => {
    const step = Math.hypot(x - line[index].x, y - line[index].y);
    assert.ok(step <= 3, `a gap of ${step}`);
  });
});

test("a line is cut at any length, between its points too", () => {
  const line = getLineFromPath("M 0 0 L 30 0 L 30 40");
  assert.deepEqual(getLineUntil({ line, length: 0 }), [{ x: 0, y: 0 }]);
  assert.deepEqual(getLineUntil({ line, length: 45 }).at(-1), { x: 30, y: 15 });
  assert.deepEqual(getLineUntil({ line, length: 70 }), line);
  assert.deepEqual(getLineUntil({ line, length: 900 }), line);
});
