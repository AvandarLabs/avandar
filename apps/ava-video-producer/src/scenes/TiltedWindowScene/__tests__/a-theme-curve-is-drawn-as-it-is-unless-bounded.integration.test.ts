import assert from "node:assert/strict";
import test from "node:test";
import {
  drawFrames,
  getFrameRange,
  getStyle,
  getWindows,
  makeSource,
  readPlan,
} from "./windowFilm.fixtures";
import {
  getBoundsFromQuad,
  getQuad,
  getWindowRect,
} from "./windowPlaces.fixtures";
import type { Storyboard } from "../../../storyboard/schema/schema";

/** Swings past its target and settles back, as a theme author may want. */
const OUT_BACK = [0.34, 1.56, 0.64, 1];
const swinging = makeSource({
  semantic: {
    motion: Object.fromEntries(
      ["entrance", "rise", "travel"].map((step) => {
        return [step, { easing: OUT_BACK }];
      }),
    ),
  },
});

/** How far a window is moved sideways from its place. */
function _getShift(window: Element): number {
  const { transform } = getStyle(window);
  return Number(/translateX\((-?[\d.]+)px\)/.exec(transform)![1]);
}

/** How far one window is off its place, frame by frame. */
function _getShifts({
  plan,
  from,
  to,
  pick,
}: Readonly<{
  plan: Storyboard;
  from: number;
  to: number;
  pick: number;
}>): number[] {
  const frames = getFrameRange({ from, to });
  const drawn = drawFrames({ plan, frames, source: swinging });
  return frames.map((frame) => {
    return _getShift(getWindows(drawn.get(frame)!).at(pick)!);
  });
}

test("a whip swings past its place on a curve that does", () => {
  const plan = readPlan({ path: "vocabulary/whip-exit" });
  const shifts = _getShifts({ plan, from: 1, to: 20, pick: 0 });
  assert.ok(Math.abs(shifts[7] + 136) < 1, `f8: ${shifts[7]}`);
  assert.equal(shifts.at(-1), 0);
});

test("a carousel slide lands as soon as a quick curve reaches its place", () => {
  const plan = readPlan({ path: "vocabulary/tilted-window" });
  const shifts = _getShifts({ plan, from: 105, to: 112, pick: -1 });
  assert.ok(Math.abs(shifts[1] - 291.6) < 1, `f106: ${shifts[1]}`);
  assert.deepEqual(new Set(shifts.slice(3)), new Set([0]), shifts.join());
});

test("a pull-back swings past its box on a curve that does", () => {
  const plan = readPlan({ path: "vocabulary/window-entrances" });
  const frames = getFrameRange({ from: 126, to: 155 });
  const drawn = drawFrames({ plan, frames, source: swinging });
  const widths = frames.map((frame) => {
    return getWindowRect(getWindows(drawn.get(frame)!)[0]).width;
  });
  assert.ok(Math.min(...widths) < widths.at(-1)! - 50, widths.join());
});

test("an inset swings past its place, or never does when it is bounded", () => {
  const read = (bounded: boolean | undefined): number[] => {
    const plan = readPlan({
      path: "vocabulary/tilted-window",
      change: (raw) => {
        raw.shots[1].props.secondary.bounded = bounded;
        return raw;
      },
    });
    return _getShifts({ plan, from: 280, to: 298, pick: -1 });
  };
  assert.ok(Math.min(...read(undefined)) < -50, read(undefined).join());
  assert.equal(Math.min(...read(true)), 0);
});

test("side windows swing toward each other, or never do when they are bounded", () => {
  const read = (bounded: boolean | undefined): number[] => {
    const plan = readPlan({
      path: "vocabulary/window-entrances",
      change: (raw) => {
        raw.shots[2].props.enter.bounded = bounded;
        return raw;
      },
    });
    const frames = getFrameRange({ from: 220, to: 240 });
    const drawn = drawFrames({ plan, frames, source: swinging });
    return frames.map((frame) => {
      const [left, right] = getWindows(drawn.get(frame)!).map((window) => {
        return getBoundsFromQuad(getQuad(window));
      });
      return right.left - left.right;
    });
  };
  const rest = read(true).at(-1)!;
  assert.ok(Math.min(...read(undefined)) < rest - 50, "the curve is kept");
  assert.ok(Math.min(...read(true)) >= rest - 0.01);
});

test("both studies ask for bounded moves where windows could meet or stay away", () => {
  const { shots: entrances } = readPlan({
    path: "vocabulary/window-entrances",
  });
  const { shots: tour } = readPlan({ path: "vocabulary/tilted-window" });
  assert.deepEqual(
    [...entrances, ...tour].flatMap((shot) => {
      return JSON.stringify(shot).includes('"bounded":true') ? [shot.id] : [];
    }),
    ["from-sides", "tall-box"],
  );
});
