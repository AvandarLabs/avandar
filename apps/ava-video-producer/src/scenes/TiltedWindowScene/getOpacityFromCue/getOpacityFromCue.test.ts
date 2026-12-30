import assert from "node:assert/strict";
import test from "node:test";
import { EASE } from "../../../motion";
import { makeEasingFromToken } from "../../../videoTheme/makeEasingFromToken/makeEasingFromToken";
import { getOpacityFromCue } from "./getOpacityFromCue";

const CUE = 20;
const DURATION = 9;

function _sample(easing: (progress: number) => number): number[] {
  return Array.from({ length: 12 }, (_, step) => {
    return getOpacityFromCue({
      frame: CUE + step,
      at: CUE,
      durationInFrames: DURATION,
      easing,
    });
  });
}

test("a fade shows nothing before its cue and at least 0.4 on it, under any curve", () => {
  (
    [
      [0.16, 1, 0.3, 1],
      [0.25, 0, 0.75, 0],
      [0.25, -1, 0.75, 2],
      [0.25, 2, 0.75, -1],
      [0.34, 1.56, 0.64, 1],
    ] as const
  ).forEach((curve) => {
    const easing = makeEasingFromToken([...curve]);
    [CUE - 1, CUE - 0.25].forEach((frame) => {
      const options = { frame, at: CUE, durationInFrames: DURATION, easing };
      assert.equal(getOpacityFromCue(options), 0, `${curve} at f${frame}`);
    });
    const levels = _sample(easing);
    assert.ok(levels[0] >= 0.4 && levels[0] < 1, `${curve}: ${levels[0]}`);
    levels.slice(1).forEach((level, index) => {
      assert.ok(level >= levels[index] && level <= 1, `${curve}: ${level}`);
    });
    assert.equal(levels[DURATION - 1], 1, `${curve} is complete`);
  });
});

test("the stage's own entrance curve is not lifted", () => {
  const levels = _sample(EASE.out);
  levels.slice(0, DURATION).forEach((level, step) => {
    assert.ok(Math.abs(level - EASE.out((step + 1) / DURATION)) < 1e-6);
  });
});
