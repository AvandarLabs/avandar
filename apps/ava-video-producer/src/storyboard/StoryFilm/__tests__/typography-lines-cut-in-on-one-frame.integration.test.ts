import assert from "node:assert/strict";
import test from "node:test";
import {
  BUILT_IN_THEME_IDS,
  getAncestors,
  getPaintedRole,
  getStyle,
  getTextWidth,
  getTheme,
  makeSource,
  readPlan,
} from "../../../scenes/TiltedWindowScene/__tests__/windowFilm.fixtures";
import { THEME_ROWS } from "../../../scenes/TiltedWindowScene/__tests__/windowThemeRows.fixtures";
import { drawFilm, getPaintedTexts } from "./filmPicture.fixtures";
import type { VideoThemeSource } from "../../../videoTheme/videoTheme.types";
import type { Storyboard } from "../../schema/schema";

const LINES = ["Model cases, visits", "and facilities once"];
const CUE = 10;

/** One statement of two lines that cuts in on frame 10. */
function _readStatement(lineStaggerFrames: number | undefined): Storyboard {
  return readPlan({
    path: "vocabulary/stepped-column-wipe",
    change: (raw) => {
      return {
        ...raw,
        shots: [
          {
            id: "statement",
            scene: "typography",
            durationInFrames: 30,
            transitionInFrames: 0,
            props: {
              lines: LINES,
              revealMode: "cut",
              revealAtFrame: CUE,
              lineStaggerFrames,
            },
          },
        ],
      };
    },
  });
}

/** The words painted on each frame, with those half revealed marked. */
function _readWords({
  lineStaggerFrames,
  frames,
  source,
}: Readonly<{
  lineStaggerFrames: number | undefined;
  frames: readonly number[];
  source?: (typeof THEME_ROWS)[number]["source"];
}>): string[] {
  const plan = _readStatement(lineStaggerFrames);
  const drawn = drawFilm({ plan, frames, source });
  return frames.map((frame) => {
    return getPaintedTexts(drawn.get(frame)!)
      .map(({ text, isComplete }) => {
        return isComplete ? text : `(${text})`;
      })
      .join(" ");
  });
}

test("a line stagger of 0 paints both lines on the cue frame under any theme", () => {
  THEME_ROWS.forEach(({ name, source }) => {
    assert.deepEqual(
      _readWords({ lineStaggerFrames: 0, frames: [9, 9.75, 10], source }),
      ["", "", LINES.join(" ")],
      name,
    );
  });
});

test("an authored or omitted line stagger still holds the second line back", () => {
  const frames = [9, 10, 11, 12, 13];
  const [first, both] = [LINES[0], LINES.join(" ")];
  assert.deepEqual(_readWords({ lineStaggerFrames: 1, frames }), [
    "",
    first,
    both,
    both,
    both,
  ]);
  assert.deepEqual(_readWords({ lineStaggerFrames: undefined, frames }), [
    "",
    first,
    first,
    first,
    both,
  ]);
});

/** The rows of a statement, each with one element per word. */
function _getStatementRows(root: Element): Element[] {
  const rows = getPaintedTexts(root).map(({ element }) => {
    return element.parentElement!;
  });
  return [...new Set(rows)];
}

function _getFontSize(row: Element): number {
  return Number.parseFloat(getStyle(row.firstElementChild!)["font-size"]);
}

/** How wide a row is painted, with the gaps between its words. */
function _getRowWidth({
  row,
  source,
}: Readonly<{ row: Element; source: VideoThemeSource }>): number {
  const role = getTheme(source).semantic.text.stage.sceneHeading;
  const words = [...row.children];
  const gaps = (words.length - 1) * Number.parseFloat(getStyle(row).gap);
  return words.reduce((width, element) => {
    const wordWidth = getTextWidth({
      text: element.textContent!,
      fontSize: _getFontSize(row),
      role: getPaintedRole({ element, role }),
    });
    return width + wordWidth;
  }, gaps);
}

/** How far below one row the next one stands. */
function _getRowStep(row: Element): number {
  const style = getStyle(row);
  const block = getAncestors(row)
    .map(getStyle)
    .find((ancestor) => {
      return ancestor["flex-direction"] === "column";
    })!;
  return (
    Number(style["line-height"]) * _getFontSize(row) +
    Number.parseFloat(style["padding-bottom"]) +
    Number.parseFloat(block.gap)
  );
}

test("the statements of the handover studies stay on the canvas, line under line, with wide letters", () => {
  const statements = [
    { path: "vocabulary/stepped-column-wipe", frames: [0, 80, 294] },
    { path: "vocabulary/field-colour-cut", frames: [0, 60] },
  ];
  BUILT_IN_THEME_IDS.forEach((themeId) => {
    [undefined, 0.125, 0.24, 0.4].forEach((letterSpacing) => {
      const source = makeSource({
        themeId,
        semantic:
          letterSpacing === undefined
            ? {}
            : { text: { stage: { sceneHeading: { letterSpacing } } } },
      });
      statements.forEach(({ path, frames }) => {
        drawFilm({ plan: readPlan({ path }), frames, source }).forEach(
          (root, frame) => {
            const label = `${themeId} ${letterSpacing}em ${path} f${frame}`;
            _getStatementRows(root).forEach((row) => {
              const width = _getRowWidth({ row, source });
              assert.ok(width <= 1920 - 2 * 40, `${label}: ${width}`);
              // From the top of a tall letter to the foot of a long one.
              const step = _getRowStep(row);
              assert.ok(step >= _getFontSize(row) * 1.15, `${label}: ${step}`);
            });
          },
        );
      });
    });
  });
});
