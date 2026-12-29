import assert from "node:assert/strict";
import test from "node:test";
import { Motion } from "../../../motion";
import { getForwardProgress } from "./getForwardProgress";

const LEG = { from: 90, to: 104 };

/** Progress on every hundredth of a frame, from before the leg until after. */
function _getProgress(
  easing: (progress: number) => number,
): Array<{ frame: number; value: number }> {
  return Array.from({ length: 1601 }, (_, index) => {
    const frame = 89 + index / 100;
    return { frame, value: getForwardProgress({ ...LEG, frame, easing }) };
  });
}

test("a curve that doubles back still only moves forward, from 0 to 1", () => {
  [
    { x1: 0.25, y1: 2, x2: 0.75, y2: -1 },
    { x1: 1, y1: 2, x2: 0, y2: -1 },
    { x1: 0, y1: -1, x2: 1, y2: 2 },
    { x1: 0.34, y1: 1.56, x2: 0.64, y2: 1 },
    { x1: 0.16, y1: 1, x2: 0.3, y2: 1 },
  ].forEach((curve) => {
    const progress = _getProgress(Motion.bezier(curve));
    assert.equal(progress[0].value, 0);
    assert.equal(progress.at(-1)?.value, 1);
    progress.slice(1).forEach(({ frame, value }, index) => {
      assert.ok(
        value >= progress[index].value,
        `${JSON.stringify(curve)} f${frame}: ${progress[index].value} to ${value}`,
      );
    });
  });
});

test("a curve that never doubles back keeps its own values", () => {
  const easing = Motion.bezier({ x1: 0.65, y1: 0, x2: 0.35, y2: 1 });
  _getProgress(easing).forEach(({ frame, value }) => {
    const raw = Motion.ramp({ frame, at: 90, dur: 14, easing });
    const tolerance = Number.isInteger(frame) ? 1e-6 : 1e-3;
    assert.ok(Math.abs(value - raw) < tolerance, `f${frame}: ${value}, ${raw}`);
  });
});

test("legs of different lengths on one curve keep their own progress", () => {
  const easing = Motion.bezier({ x1: 0.65, y1: 0, x2: 0.35, y2: 1 });
  [14, 30, 14].forEach((length) => {
    const halfway = getForwardProgress({
      frame: 90 + length / 2,
      from: 90,
      to: 90 + length,
      easing,
    });
    const quarter = getForwardProgress({
      frame: 90 + 7 / 2,
      from: 90,
      to: 90 + length,
      easing,
    });
    assert.ok(Math.abs(halfway - 0.5) < 1e-6, `${length}: ${halfway}`);
    const expected = easing(3.5 / length);
    assert.ok(Math.abs(quarter - expected) < 1e-3, `${length}: ${quarter}`);
  });
});

test("a leg that a stopped tempo never ends stands at its first point", () => {
  const easing = Motion.bezier({ x1: 0.65, y1: 0, x2: 0.35, y2: 1 });
  [Infinity, 1e12].forEach((to) => {
    [10, 0.25, 400].forEach((frame) => {
      const progress = getForwardProgress({ frame, from: 0, to, easing });
      assert.ok(progress >= 0 && progress < 1e-6, `${to} f${frame}`);
    });
  });
});
