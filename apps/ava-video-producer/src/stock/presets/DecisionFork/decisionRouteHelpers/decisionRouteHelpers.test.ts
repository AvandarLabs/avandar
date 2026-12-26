import assert from "node:assert/strict";
import test from "node:test";
import { Motion } from "../../../../motion";
import { getForwardProgress } from "../../../primitives/getForwardProgress/getForwardProgress";
import {
  getMarkerDistanceFromFrame,
  getPointAtDistanceFromRoute,
  getRailXFromBranch,
  getRouteLengthFromPoints,
  getSubpathFromRoute,
  makeRoutePointsFromRail,
} from "./decisionRouteHelpers";

test("rails take each branch's outer column boundary", () => {
  const rails = [0, 1, 2, 3].map((index) => {
    return getRailXFromBranch({ index, branchCount: 4, branchSpacing: 220 });
  });
  assert.deepEqual(rails, [40, 260, 700, 920]);
  const three = [0, 1, 2].map((index) => {
    return getRailXFromBranch({
      index,
      branchCount: 3,
      branchSpacing: 880 / 3,
    });
  });
  assert.equal(new Set(three).size, 3);
});

test("the sampled point and the subpath tip are the same arc-length point", () => {
  const points = makeRoutePointsFromRail({
    columnX: 150,
    railX: 40,
    portY: 400.5,
  });
  const total = getRouteLengthFromPoints(points);
  [0, 100, 440, 543, total].forEach((distance) => {
    const point = getPointAtDistanceFromRoute({
      points,
      distance: Math.min(distance, total),
    });
    const d = getSubpathFromRoute({
      points,
      distance: Math.min(distance, total),
    });
    const numbers = [...d.matchAll(/-?\d+(?:\.\d+)?/gu)].map((match) => {
      return Number(match[0]);
    });
    assert.deepEqual([numbers.at(-2), numbers.at(-1)], [point.x, point.y]);
  });
  assert.deepEqual(getPointAtDistanceFromRoute({ points, distance: total }), {
    x: 150,
    y: 400.5,
  });
});

test("marker distance rests through the dwell and lands at the contact frame", () => {
  const easing = Motion.bezier({ x1: 0.45, y1: 0, x2: 0.55, y2: 1 });
  const at = (frame: number) => {
    return getMarkerDistanceFromFrame({
      frame,
      totalLength: 500,
      dwellDistance: 250,
      easing,
    });
  };
  assert.equal(at(72), 0);
  assert.equal(at(87), 250);
  assert.equal(at(93), 250);
  assert.equal(at(112), 500);
  assert.ok(at(100) > 250 && at(100) < 500);
});

test("a doubling-back curve still only moves forward from 0 to 1", () => {
  const easing = Motion.bezier({ x1: 0.25, y1: 2, x2: 0.75, y2: -1 });
  let previous = 0;
  for (let frame = 72; frame <= 87; frame += 0.25) {
    const value = getForwardProgress({ frame, from: 72, to: 87, easing });
    assert.ok(value >= previous && value <= 1, `f${frame}`);
    previous = value;
  }
  assert.equal(previous, 1);
});
