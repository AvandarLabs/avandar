/*
 * The frame gate reads a finished render, which no test here has. These tests
 * hold the two studies to what the gate measures, in the drawn frames: how much
 * of the picture the bright windows cover, and whether a name stands alone on a
 * field for only a frame or two.
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  CUT_REVERSAL_FRAMES,
  LUMA_JUMP,
} from "../../../../scripts/lib/FrameGateMeasurements/FrameGateMeasurements.constants";
import {
  BUILT_IN_THEME_IDS,
  drawFrames,
  getFrameRange,
  getOpacity,
  getStyle,
  getWindows,
  makeSource,
  readPlan,
} from "./windowFilm.fixtures";
import {
  getBoundsFromQuad,
  getCornersFromBox,
  getQuad,
  getSharedArea,
} from "./windowPlaces.fixtures";

const entrances = readPlan({ path: "vocabulary/window-entrances" });
const tour = readPlan({ path: "vocabulary/tilted-window" });
const CANVAS = { left: 0, top: 0, right: 1920, bottom: 1080 };
/**
 * How much a picture adds to the gate's reading for the share of the dark
 * frame it covers, measured on rendered stills. The Import preview is read
 * where it is brightest, on the white page behind its sidebar.
 */
const BRIGHTNESS = { dashboards: 200, importPage: 240 };
/** Frames on either side of a frame that the gate compares it with. */
const NUM_TILE_NEIGHBORS = 4;

/** How much light the windows add to the average of a frame. */
function _getWindowLight({
  root,
  brightness,
}: Readonly<{ root: Element; brightness: number }>): number {
  const area = getWindows(root).reduce((sum, window) => {
    const shared = getSharedArea({
      first: getCornersFromBox(CANVAS),
      second: getQuad(window),
    });
    return sum + getOpacity(window) * shared;
  }, 0);
  return (brightness * area) / (1920 * 1080);
}

test("the turning card does not light the dark field up again right after the cut", () => {
  const frames = getFrameRange({ from: 340, to: 383 });
  BUILT_IN_THEME_IDS.forEach((themeId) => {
    const drawn = drawFrames({
      plan: entrances,
      frames,
      source: makeSource({ themeId }),
    });
    const light = frames.map((frame) => {
      return _getWindowLight({
        root: drawn.get(frame)!,
        brightness: BRIGHTNESS.dashboards,
      });
    });
    const afterCut = light.slice(0, CUT_REVERSAL_FRAMES + 1);
    const swing = Math.max(...afterCut) - Math.min(...afterCut);
    assert.ok(swing < LUMA_JUMP, `${themeId}: ${swing} back after the cut`);
    light.slice(1).forEach((level, index) => {
      const step = Math.abs(level - light[index]);
      assert.ok(step < LUMA_JUMP, `${themeId}: ${step} at f${341 + index}`);
    });
  });
});

test("the Import window comes in without lighting the field up in one step", () => {
  const frames = getFrameRange({ from: 0, to: 20 });
  BUILT_IN_THEME_IDS.forEach((themeId) => {
    const drawn = drawFrames({
      plan: tour,
      frames,
      source: makeSource({ themeId }),
    });
    const light = frames.map((frame) => {
      return _getWindowLight({
        root: drawn.get(frame)!,
        brightness: BRIGHTNESS.importPage,
      });
    });
    light.slice(1).forEach((level, index) => {
      const step = Math.abs(level - light[index]);
      assert.ok(step < LUMA_JUMP, `${themeId}: ${step} at f${1 + index}`);
    });
  });
});

test("a name alone on an empty field stands long enough to be read as a picture", () => {
  const drawn = drawFrames({
    plan: entrances,
    frames: getFrameRange({ from: 0, to: 20 }),
  });
  const isEmpty = (frame: number): boolean => {
    const [window] = getWindows(drawn.get(frame)!);
    const { "clip-path": clip = "" } = getStyle(window);
    // Every column of the staircase still lies on the bottom edge.
    const reach = Array.from(clip.matchAll(/% ([\d.]+)%/g), ([, height]) => {
      return Number(height);
    });
    return reach.length > 0 && Math.min(...reach) === 100;
  };
  const numEmpty = getFrameRange({ from: 0, to: 20 }).filter(isEmpty).length;
  assert.equal(numEmpty, NUM_TILE_NEIGHBORS + 1);
  assert.equal(isEmpty(NUM_TILE_NEIGHBORS), true, "the first frames of all");
});

test("the light field opens with both windows already on their way in", () => {
  BUILT_IN_THEME_IDS.forEach((themeId) => {
    const drawn = drawFrames({
      plan: entrances,
      frames: getFrameRange({ from: 220, to: 224 }),
      source: makeSource({ themeId }),
    });
    const getInside = (frame: number): number[] => {
      return getWindows(drawn.get(frame)!).map((window, side) => {
        const { left, right } = getBoundsFromQuad(getQuad(window));
        return side === 0 ? right : CANVAS.right - left;
      });
    };
    const [left, right] = getInside(220);
    assert.ok(left >= 300, `${themeId}: ${left} of the left one`);
    assert.ok(right >= 300, `${themeId}: ${right} of the right one`);
    getInside(224).forEach((inside, side) => {
      assert.ok(inside > [left, right][side], `${themeId}: still moving`);
    });
  });
});
