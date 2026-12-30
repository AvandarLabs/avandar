import assert from "node:assert/strict";
import test from "node:test";
import { Motion } from "../../../motion";
import { getForwardProgress } from "../getForwardProgress/getForwardProgress";
import { getLandingEasingFromCurve } from "./getLandingEasingFromCurve";

const LEG = { from: 90, to: 104 };

const OVERSHOOTS = Motion.bezier({ x1: 0.34, y1: 1.56, x2: 0.64, y2: 1 });
/** Curves a theme may name, by what they do on the way to their target. */
const CURVES = {
  "eases in and out": Motion.bezier({ x1: 0.65, y1: 0, x2: 0.35, y2: 1 }),
  "arrives slowly": Motion.bezier({ x1: 0.16, y1: 1, x2: 0.3, y2: 1 }),
  "doubles back": Motion.bezier({ x1: 0.25, y1: 2, x2: 0.75, y2: -1 }),
  overshoots: OVERSHOOTS,
  "swings past both ends": Motion.bezier({
    x1: 1 / 3,
    y1: 2,
    x2: 2 / 3,
    y2: 2,
  }),
};

Object.entries(CURVES).forEach(([name, curve]) => {
  test(`a curve that ${name} lands on the last frame, not before`, () => {
    const easing = getLandingEasingFromCurve(curve);
    const progress = Array.from({ length: 1401 }, (_, index) => {
      const frame = LEG.from + index / 100;
      return getForwardProgress({ ...LEG, frame, easing });
    });
    assert.equal(progress.at(-1), 1);
    progress.slice(0, -1).forEach((value, index) => {
      assert.ok(value < 1, `landed at f${LEG.from + index / 100}`);
    });
  });
});

test("a curve that only arrives at its end keeps its own values", () => {
  (["eases in and out", "arrives slowly", "doubles back"] as const).forEach(
    (name) => {
      const curve = CURVES[name];
      const easing = getLandingEasingFromCurve(curve);
      Array.from({ length: 101 }, (_, index) => {
        return index / 100;
      }).forEach((progress) => {
        assert.equal(easing(progress), curve(progress), `${name} ${progress}`);
      });
    },
  );
});

test("a curve that arrives early keeps its shape up to its arrival", () => {
  const easing = getLandingEasingFromCurve(OVERSHOOTS);
  const arrival = Array.from({ length: 1001 }, (_, index) => {
    return index / 1000;
  }).find((progress) => {
    return OVERSHOOTS(progress) >= 1;
  })!;
  assert.ok(arrival < 0.7);
  [0.25, 0.5, 0.75].forEach((progress) => {
    const expected = OVERSHOOTS(progress * arrival);
    assert.ok(Math.abs(easing(progress) - expected) < 0.005, `${progress}`);
  });
});
