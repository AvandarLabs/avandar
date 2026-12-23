/** The drawn report under the extremes a valid theme may ask for. */
import assert from "node:assert/strict";
import test from "node:test";
import { assertClearCopy } from "./assertClearCopy";
import { getInkBox, isInside } from "./ReportPaint";
import {
  canDraw,
  drawReport,
  getReportFrame,
  INPUTS,
  THEME_NAMES,
  WIDE_BODIES,
} from "./reportStage";

/** Frames beside every cue and inside every move. */
const CUE_FRAMES = [
  12, 22, 26, 42, 48, 58, 66, 73, 81, 90, 104, 118, 128, 131, 132, 137, 149,
];

const CANVAS = { left: 0, top: 0, right: 960, bottom: 600 };

function _getLineSteps({
  inputName,
  themeName,
}: Readonly<{ inputName: string; themeName: string }>): number[] {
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

  test(`everything painted stays on the canvas under ${themeName}`, () => {
    drawable.forEach(([inputName, input]) => {
      CUE_FRAMES.forEach((frame) => {
        getReportFrame({ input, frame, themeName }).shapes.forEach((shape) => {
          const { left, top, right, bottom } = getInkBox(shape);
          assert.ok(
            isInside({ left, top, right, bottom }, CANVAS),
            `${inputName} f${frame}: ${JSON.stringify(shape.markers)} reaches ${[left, top, right, bottom].map(Math.round)}`,
          );
        });
      });
    });
  });
});

test("page numbers follow the theme until they would leave their slot", () => {
  const getNumberSize = (themeName: string) => {
    const { texts } = getReportFrame({ frame: 150, themeName });
    return texts.find(({ markers }) => {
      return "data-page-number" in markers;
    })?.fontSize;
  };
  assert.equal(getNumberSize("classic"), 12);
  assert.equal(getNumberSize("font-step-3xs-at-36"), 36);
  assert.equal(getNumberSize("font-step-3xs-at-40"), 40);
  // A 106-unit page leaves 84 units between its insets, or 64.6 px of type.
  ["font-step-3xs-at-96", "studio-numbers-at-96"].forEach((themeName) => {
    const largest = getNumberSize(themeName) ?? 0;
    assert.ok(Math.abs(largest - 84 / 1.3) < 1e-9, `${themeName}: ${largest}`);
  });
});

test("three full pages keep a line height of 3.5", () => {
  ["dense", "dense spread"].forEach((inputName) => {
    const steps = _getLineSteps({
      inputName,
      themeName: "data-line-height-3.5",
    });
    assert.deepEqual(new Set(steps), new Set([84, 49]), inputName);
  });
});

test("leading tightens only when the longest copy would not fit", () => {
  const steps = _getLineSteps({
    inputName: WIDE_BODIES,
    themeName: "data-line-height-3.5",
  });
  const largest = Math.max(...steps);
  assert.ok(largest < 84 && largest > 24, `title step ${largest}`);
});
