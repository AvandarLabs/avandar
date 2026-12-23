/** The drawn report under the extremes a valid theme may ask for. */
import assert from "node:assert/strict";
import test from "node:test";
import { assertClearCopy } from "./assertClearCopy";
import {
  canDraw,
  drawReport,
  getReportFrame,
  INPUTS,
  THEME_NAMES,
  WIDE_BODIES,
  type ThemeName,
} from "./reportStage";

/** Frames beside every cue and inside every move. */
const CUE_FRAMES = [
  12, 22, 26, 42, 48, 58, 66, 73, 81, 90, 104, 118, 128, 131, 132, 137, 149,
];

/** The last frame before a theme's loop fade starts. */
const LAST_FULL_FRAME: Partial<Record<ThemeName, number>> = {
  "long-loop-fade": 149,
  "slowest-everything": 149,
};

/** Lines so wild that no outline can be read as a box. */
const UNREADABLE_LINES: ThemeName[] = ["wildest-lines"];

function _getLineSteps({
  inputName,
  themeName,
}: Readonly<{ inputName: string; themeName: ThemeName }>): number[] {
  const input = INPUTS[inputName];
  const markup = drawReport({ input, frame: 150, themeName });
  return [...markup.matchAll(/<tspan[^>]* dy="([^"]+)"/g)]
    .map(([, step]) => {
      return Number(Number(step).toFixed(3));
    })
    .filter(Boolean);
}

THEME_NAMES.forEach((themeName) => {
  const drawable = Object.entries(INPUTS).filter(([inputName]) => {
    return canDraw({ themeName, inputName });
  });

  test(`the drawn hold is one still picture under ${themeName}`, () => {
    const lastFrame = LAST_FULL_FRAME[themeName] ?? 167;
    drawable.forEach(([inputName, input]) => {
      const settled = drawReport({ input, frame: lastFrame, themeName });
      [12, 11.5, 6, 1].forEach((early) => {
        const frame = lastFrame - early;
        assert.equal(
          drawReport({ input, frame, themeName }),
          settled,
          `${inputName} f${frame}`,
        );
      });
    });
  });

  if (UNREADABLE_LINES.includes(themeName)) {
    return;
  }
  test(`no word is covered, crossed or outside its paper under ${themeName}`, () => {
    drawable.forEach(([inputName, input]) => {
      CUE_FRAMES.forEach((frame) => {
        assertClearCopy({
          report: getReportFrame({ input, frame, themeName }),
          context: `${inputName} f${frame}`,
        });
      });
    });
  });
});

test("page numbers follow the theme until they would leave their slot", () => {
  const getNumberSize = (themeName: ThemeName) => {
    const { texts } = getReportFrame({ frame: 150, themeName });
    return texts.find(({ markers }) => {
      return "data-page-number" in markers;
    })?.fontSize;
  };
  assert.equal(getNumberSize("classic"), 12);
  assert.equal(getNumberSize("numbers-36"), 36);
  assert.equal(getNumberSize("numbers-40"), 40);
  const largest = getNumberSize("numbers-96");
  assert.ok(largest !== undefined && largest > 40 && largest < 96);
});

test("three full pages keep a line height of 3.5", () => {
  ["dense", "dense spread"].forEach((inputName) => {
    const steps = _getLineSteps({ inputName, themeName: "line-height-3.5" });
    assert.deepEqual(new Set(steps), new Set([84, 49]), inputName);
  });
});

test("leading tightens only when the longest copy would not fit", () => {
  const steps = _getLineSteps({
    inputName: WIDE_BODIES,
    themeName: "line-height-3.5",
  });
  const largest = Math.max(...steps);
  assert.ok(largest < 84 && largest > 24, `title step ${largest}`);
});
