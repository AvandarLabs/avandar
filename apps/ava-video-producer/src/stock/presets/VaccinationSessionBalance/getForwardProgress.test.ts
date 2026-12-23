import assert from "node:assert/strict";
import test from "node:test";
import { Motion } from "../../../motion";
import { getForwardProgress } from "./getForwardProgress";

const LEG = { from: 90, to: 104 };
/** Every quarter frame from before the leg until after it. */
const FRAMES = Array.from({ length: 81 }, (_, index) => {
  return 87 + index / 4;
});

function _getProgress(easing: (progress: number) => number): number[] {
  return FRAMES.map((frame) => {
    return getForwardProgress({ ...LEG, frame, easing });
  });
}

test("a curve that doubles back still only moves forward, from 0 to 1", () => {
  [
    { x1: 0.25, y1: 2, x2: 0.75, y2: -1 },
    { x1: 1, y1: 2, x2: 0, y2: -1 },
    { x1: 0, y1: -1, x2: 1, y2: 2 },
    { x1: 0.34, y1: 1.56, x2: 0.64, y2: 1 },
  ].forEach((curve) => {
    const progress = _getProgress(Motion.bezier(curve));
    assert.equal(progress[0], 0);
    assert.equal(progress.at(-1), 1);
    progress.slice(1).forEach((value, index) => {
      assert.ok(
        value >= progress[index],
        `${JSON.stringify(curve)} f${FRAMES[index + 1]}: ${progress[index]} to ${value}`,
      );
    });
  });
});

test("a curve that never doubles back keeps its own values", () => {
  const easing = Motion.bezier({ x1: 0.65, y1: 0, x2: 0.35, y2: 1 });
  _getProgress(easing).forEach((progress, index) => {
    const raw = Motion.ramp({ frame: FRAMES[index], at: 90, dur: 14, easing });
    assert.ok(Math.abs(progress - raw) < 1e-6);
  });
});
