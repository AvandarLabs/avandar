/** No theme changes the order of the cycle, its account or its last hold. */
import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import {
  drawBattery,
  INPUTS,
  THEME_NAMES,
  THEME_SOURCES,
  type InputName,
} from "./batteryStage";
import { readBatteryFrame, type BatteryFrame } from "./readBatteryFrame";

const LOOP_FRAMES = 180;
/** Frames the finished account can be read before the loop fades. */
const READING_HOLD = 12;

type Story = {
  /** Last frame energy comes in on. */
  charged: number;
  /** First frame the hand is on the button. */
  pressed: number;
  /** First and last frame energy goes out on. */
  dispatched: number;
  delivered: number;
  /** First frame the account is written on. */
  written: number;
};

function _readFrames({
  inputName,
  themeName,
}: Readonly<{ inputName: InputName; themeName: string }>): BatteryFrame[] {
  return Array.from({ length: LOOP_FRAMES }, (_, frame) => {
    return readBatteryFrame(drawBattery({ frame, inputName, themeName }));
  });
}

/** The last frame a leg is drawn as moving on, or -1. */
function _findLastFrame({
  frames,
  isMoving,
}: Readonly<{
  frames: readonly BatteryFrame[];
  isMoving: (frame: BatteryFrame) => boolean;
}>): number {
  return frames.reduce((last, frame, index) => {
    return isMoving(frame) ? index : last;
  }, -1);
}

function _getStory(frames: readonly BatteryFrame[]): Story {
  const isMoving = (leg: string) => {
    return ({ activeLegs }: BatteryFrame) => {
      return activeLegs.some((active) => {
        return active === leg;
      });
    };
  };
  return {
    charged: _findLastFrame({ frames, isMoving: isMoving("charge") }),
    pressed: frames.findIndex(({ hand, button }) => {
      return hand.x === button.x && hand.y === button.y;
    }),
    dispatched: frames.findIndex(isMoving("delivery")),
    delivered: _findLastFrame({ frames, isMoving: isMoving("delivery") }),
    written: frames.findIndex(({ equation }) => {
      return equation !== "";
    }),
  };
}

function _assertStory({
  frames,
  themeName,
}: Readonly<{ frames: readonly BatteryFrame[]; themeName: string }>): void {
  const story = _getStory(frames);
  const { charged, pressed, dispatched, delivered, written } = story;
  const { loopFade } = makeResolvedVideoThemeFromSource(
    THEME_SOURCES[themeName],
  ).semantic.motion;
  const detail = JSON.stringify(story);
  assert.ok(charged > 0 && charged < pressed, detail);
  assert.ok(pressed < dispatched, detail);
  assert.ok(dispatched < delivered && delivered < written, detail);
  assert.ok(
    written + READING_HOLD <= LOOP_FRAMES - loopFade.graphic,
    `${detail}, fade ${loopFade.graphic}`,
  );
}

/** The fill rises, rests, falls and rests, whatever the theme's curve does. */
function _assertFillTurnsOnce({
  frames,
  inputName,
}: Readonly<{ frames: readonly BatteryFrame[]; inputName: InputName }>): void {
  const { battery, cycle } = INPUTS[inputName];
  const start = battery.initialStoredKwh;
  const peak = start + cycle.chargeInputKwh - cycle.chargeLossKwh;
  const heights = frames.map(({ fillHeight }) => {
    return fillHeight;
  });
  const top = (150 * peak) / battery.capacityKwh;
  const reached = heights.findIndex((height) => {
    return Math.abs(height - top) < 1e-9;
  });
  assert.ok(reached > 0, `the fill never reaches ${top}`);
  heights.slice(1).forEach((height, index) => {
    const change = height - heights[index];
    assert.ok(
      index + 1 <= reached ? change >= -1e-9 : change <= 1e-9,
      `the fill turns back at f${index + 1}`,
    );
  });
}

THEME_NAMES.forEach((themeName) => {
  test(`${themeName}: charge, press, dispatch and account keep their order`, () => {
    const inputName = "changed";
    const frames = _readFrames({ inputName, themeName });
    _assertStory({ frames, themeName });
    _assertFillTurnsOnce({ frames, inputName });
    frames.forEach(({ windows }, frame) => {
      const numActive = windows.filter(({ state }) => {
        return state === "active";
      }).length;
      assert.ok(numActive <= 1, `f${frame}`);
    });
    const { written } = _getStory(frames);
    frames.slice(written).forEach(({ equation, activeLegs }, index) => {
      assert.equal(equation, "2 + 7 = 2.75 + 5 + 0.5 + 0.75");
      assert.deepEqual(activeLegs, [], `f${written + index}`);
    });
  });
});
