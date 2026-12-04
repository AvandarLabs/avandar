import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { getObstacleBoxesFromShape } from "./getObstacleBoxesFromShape";
import type { StockObstacleBox } from "../../primitives/getBoundsClearedOfObstacles";

function _union(boxes: readonly StockObstacleBox[]): StockObstacleBox {
  return {
    xMin: Math.min(...boxes.map(prop("xMin"))),
    xMax: Math.max(...boxes.map(prop("xMax"))),
    yMin: Math.min(...boxes.map(prop("yMin"))),
    yMax: Math.max(...boxes.map(prop("yMax"))),
  };
}

test("a stroked rect is a ring of edge boxes, not a filled box", () => {
  const boxes = getObstacleBoxesFromShape({
    shape: { kind: "rect", x: 10, y: 20, width: 100, height: 50 },
    halfStroke: 1,
  });
  assert.deepEqual(_union(boxes), { xMin: 9, xMax: 111, yMin: 19, yMax: 71 });
  assert.ok(
    boxes.every((box) => {
      return box.xMax - box.xMin <= 3 || box.yMax - box.yMin <= 3;
    }),
  );
});

test("a path of straight commands follows its stroke", () => {
  const boxes = getObstacleBoxesFromShape({
    shape: { kind: "path", d: "M0 0 H10 v10" },
    halfStroke: 0.5,
  });
  assert.deepEqual(_union(boxes), {
    xMin: 0,
    xMax: 10.5,
    yMin: -0.5,
    yMax: 10,
  });
});

test("implicit groups after a moveto are linetos", () => {
  const boxes = getObstacleBoxesFromShape({
    shape: { kind: "path", d: "M0 0 10 0 10 10" },
    halfStroke: 0.5,
  });
  assert.deepEqual(_union(boxes), {
    xMin: 0,
    xMax: 10.5,
    yMin: -0.5,
    yMax: 10,
  });
});

test("a malformed group stops the path and drops its open run", () => {
  const boxes = getObstacleBoxesFromShape({
    shape: { kind: "path", d: "M0 0 L10 0 L5" },
    halfStroke: 0.5,
  });
  assert.deepEqual(boxes, []);
});

test("a closed run before a malformed command is kept", () => {
  const boxes = getObstacleBoxesFromShape({
    shape: { kind: "path", d: "M0 0 L10 0 L10 10 Z 5" },
    halfStroke: 0.5,
  });
  assert.ok(boxes.length > 0);
});

test("a quadratic curve reaches its sampled extreme", () => {
  const boxes = getObstacleBoxesFromShape({
    shape: { kind: "path", d: "M0 30 Q50 10 100 30" },
    halfStroke: 0.5,
  });
  const { yMin, yMax } = _union(boxes);
  assert.ok(yMin >= 19 && yMin < 20.2);
  assert.ok(yMax >= 30);
});

test("a circle outline stays inside its outer radius", () => {
  const { xMin, xMax } = _union(
    getObstacleBoxesFromShape({
      shape: { kind: "circle", cx: 0, cy: 0, r: 10 },
      halfStroke: 0.5,
    }),
  );
  assert.ok(xMin >= -10.6 && xMin <= -9.9 && xMax <= 10.6 && xMax >= 9.9);
});
