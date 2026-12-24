import assert from "node:assert/strict";
import test from "node:test";
import {
  drawFrames,
  drawMarkup,
  findText,
  getFrameRange,
  getOpacity,
  getTextOpacity,
  getWindows,
  readPlan,
} from "./windowFilm.fixtures";
import {
  getBoundsFromQuad,
  getCornersFromBox,
  getQuad,
  getSharedArea,
  getWindowRect,
} from "./windowPlaces.fixtures";
import { STOPPED_ROW, THEME_ROWS } from "./windowThemeRows.fixtures";

const entrances = readPlan({ path: "vocabulary/window-entrances" });
const tour = readPlan({ path: "vocabulary/tilted-window" });
const CANVAS = { left: 0, top: 0, right: 1920, bottom: 1080 };
/** What a fade has to reach on the frame that calls for it. */
const LEAST_OPACITY = 0.4;

/** How much of the canvas a window covers, weighed by its opacity. */
function _getPaintedArea(window: Element): number {
  return (
    getOpacity(window) *
    getSharedArea({
      first: getCornersFromBox(CANVAS),
      second: getQuad(window),
    })
  );
}

function _getLeft(window: Element): number {
  return getBoundsFromQuad(getQuad(window)).left;
}

test("two windows from the sides land in their places without meeting or passing them", () => {
  const frames = getFrameRange({ from: 220, to: 240, step: 0.25 });
  THEME_ROWS.forEach(({ name: row, source }) => {
    const drawn = drawFrames({ plan: entrances, frames, source });
    const lefts = frames.map((frame) => {
      const windows = getWindows(drawn.get(frame)!);
      const [first, second] = windows.map(getQuad);
      const shared = getSharedArea({ first, second });
      assert.ok(shared <= 0.5, `${row}: ${shared} shared at f${frame}`);
      if (frame >= 222) {
        windows.forEach((window) => {
          assert.ok(_getPaintedArea(window) > 0, `${row}: empty at f${frame}`);
        });
      }
      return windows.map(_getLeft);
    });
    lefts.slice(1).forEach(([left, right], index) => {
      const [leftBefore, rightBefore] = lefts[index];
      const frame = frames[index + 1];
      assert.ok(left >= leftBefore - 0.01, `${row}: left at f${frame}`);
      assert.ok(right <= rightBefore + 0.01, `${row}: right at f${frame}`);
    });
  });
});

test("the joined card is painted from the first frame of its shot", () => {
  const frames = getFrameRange({ from: 340, to: 344, step: 0.5 });
  THEME_ROWS.forEach(({ name: row, source }) => {
    const drawn = drawFrames({ plan: entrances, frames, source });
    frames.forEach((frame) => {
      const windows = getWindows(drawn.get(frame)!);
      const area = windows.reduce((sum, window) => {
        assert.ok(
          getOpacity(window) >= LEAST_OPACITY,
          `${row}: ${getOpacity(window)} opaque at f${frame}`,
        );
        return sum + _getPaintedArea(window);
      }, 0);
      // A hundredth of the canvas: enough to see that something has come.
      assert.ok(area >= 0.01 * 1920 * 1080, `${row}: ${area} at f${frame}`);
    });
  });
});

test("pair labels can be read on their cue, and only from there", () => {
  THEME_ROWS.forEach(({ name: row, source }) => {
    [
      { labels: ["Case records", "Facilities"], cue: 240 },
      { labels: ["Dashboard editor", "Dashboard preview"], cue: 383 },
    ].forEach(({ labels, cue }) => {
      const frames = getFrameRange({ from: cue - 0.25, to: cue + 12 });
      const drawn = drawFrames({
        plan: entrances,
        frames: [cue - 0.25, cue, ...frames.slice(1)],
        source,
      });
      labels.forEach((text) => {
        assert.equal(
          findText({ root: drawn.get(cue - 0.25)!, text }),
          undefined,
          `${row}: ${text}`,
        );
        const levels = [cue, ...frames.slice(1)].map((frame) => {
          return getTextOpacity({ root: drawn.get(frame)!, text });
        });
        assert.ok(levels[0] >= LEAST_OPACITY, `${row}: ${text} ${levels[0]}`);
        levels.slice(1).forEach((level, index) => {
          assert.ok(level >= levels[index], `${row}: ${text} fades back`);
        });
        assert.equal(levels.at(-1), 1, `${row}: ${text} is complete`);
      });
    });
  });
});

test("the inset is on the canvas one frame after its cue and never passes its place", () => {
  const frames = getFrameRange({ from: 280, to: 300, step: 0.5 });
  THEME_ROWS.forEach(({ name: row, source }) => {
    const drawn = drawFrames({
      plan: tour,
      frames: [279.75, ...frames],
      source,
    });
    assert.equal(getWindows(drawn.get(279.75)!).length, 1, row);
    const lefts = frames.map((frame) => {
      const [, inset] = getWindows(drawn.get(frame)!);
      if (frame >= 281) {
        const area = _getPaintedArea(inset);
        assert.ok(area > 0, `${row}: offstage at f${frame}`);
      }
      return _getLeft(inset);
    });
    lefts.slice(1).forEach((left, index) => {
      assert.ok(
        left <= lefts[index] + 0.01,
        `${row}: runs back at f${frames[index + 1]}`,
      );
    });
    assert.equal(lefts.at(-1), lefts[frames.indexOf(298)], `${row}: at rest`);
  });
});

test("the pull-back only draws back and the map only slides on", () => {
  const pull = getFrameRange({ from: 126, to: 154, step: 0.5 });
  const slide = getFrameRange({ from: 105, to: 113, step: 0.5 });
  THEME_ROWS.forEach(({ name: row, source }) => {
    const drawn = drawFrames({ plan: entrances, frames: pull, source });
    pull.reduce(
      (before, frame) => {
        const rect = getWindowRect(getWindows(drawn.get(frame)!)[0]);
        assert.ok(rect.width <= before.width + 0.01, `${row}: f${frame}`);
        assert.ok(rect.x >= before.x - 0.01, `${row}: f${frame}`);
        return rect;
      },
      getWindowRect(getWindows(drawn.get(126)!)[0]),
    );
    const maps = drawFrames({ plan: tour, frames: slide, source });
    slide.reduce((before, frame) => {
      const map = getWindows(maps.get(frame)!).at(-1)!;
      const left = _getLeft(map);
      assert.ok(left <= before + 0.01, `${row}: runs back at f${frame}`);
      assert.ok(frame < 106 || _getPaintedArea(map) > 0, `${row}: f${frame}`);
      return left;
    }, Infinity);
  });
});

test("a stopped tempo draws no value that is not a number", () => {
  [
    { plan: entrances, frames: [40, 180, 240, 300, 383, 440] },
    { plan: tour, frames: [60, 118, 190, 262, 298] },
  ].forEach(({ plan, frames }) => {
    drawMarkup({ plan, frames, source: STOPPED_ROW.source }).forEach(
      (markup, index) => {
        assert.doesNotMatch(markup, /NaN|Infinity/, `f${frames[index]}`);
      },
    );
  });
});
