import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import {
  getWordsFromMarkup,
  listWordClashes,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { assertFollowsSentinelTheme } from "../../PrivateCaseConversation/__tests__/assertFollowsSentinelTheme";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  getDistance,
  getPaintedInkFromMarkup,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getSegmentsFromPath } from "../../PrivateCaseConversation/__tests__/getSegmentsFromPath";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { DistanceBufferEnvelope } from "../DistanceBufferEnvelope";
import {
  BUFFER_INPUT_NAMES,
  BUFFER_INPUTS,
  bufferStage,
  getCenters,
  getInks,
} from "./bufferStage";
import type { Input } from "../DistanceBufferEnvelope.schema";

const { draw, getTheme, paintThemes } = bufferStage;

/** The themes that draw lines by hand. */
const ROUGH_THEMES = ["rough-lines", "wildest-lines"];

/** A frame without the lines that lie under the marks of the locations. */
function _getWithoutPlotLines(markup: string): string {
  const start = markup.indexOf('<g data-plot-lines=""');
  if (start < 0) {
    return markup;
  }
  const end = markup.indexOf('<g data-plot-marks=""');
  assert.ok(end > start, "The marks are painted over the lines");
  return markup.slice(0, start) + markup.slice(end);
}

/** A frame without the numbers on round marks, which are tested below. */
function _getWithoutKeys(markup: string): string {
  return markup.replace(/<g data-key-fill="[^"]*">.*?<\/g>/g, "");
}

BUFFER_INPUT_NAMES.forEach((name) => {
  test(`no words run into words or lines in any theme: ${name}`, () => {
    paintThemes.forEach((themeName) => {
      [12, 60, 100, 143].forEach((frame) => {
        const markup = draw({ input: BUFFER_INPUTS[name], frame, themeName });
        assert.deepEqual(
          listWordClashes({
            // The box around a stretch of a round outline drawn by hand is
            // much larger than its ink, so these are measured below.
            markup: ROUGH_THEMES.includes(themeName)
              ? _getWithoutKeys(_getWithoutPlotLines(markup))
              : _getWithoutPlotLines(markup),
          }),
          [],
          `${name} ${themeName} f${frame}`,
        );
      });
    });
  });
});

test("every word is readable on what it stands on in any theme", () => {
  [...new Set([...INK_THEMES, ...paintThemes])].forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [12, 89, 109, 143].forEach((frame) => {
      const markup = draw({
        input: BUFFER_INPUTS.default,
        frame,
        themeName,
      });
      assert.deepEqual(
        listFaintWords({ markup: _getWithoutKeys(markup), ground }),
        [],
        `${themeName} f${frame}`,
      );
    });
  });
});

/** Checks every number on a mark against what the mark is filled with. */
function _assertKeysAreReadable({
  markup,
  ground,
  where,
}: Readonly<{ markup: string; ground: string; where: string }>): void {
  const pairs = [
    ...markup.matchAll(
      /data-key-fill="([^"]*)"[^>]*>(?:(?!<\/g>).)*?<text[^>]* fill="([^"]*)"/g,
    ),
  ];
  assert.ok(pairs.length > 0, where);
  pairs.forEach(([, fill, ink]) => {
    const contrast = getPaintedContrast({
      fill: ink,
      opacity: 1,
      ground: fill === "none" ? ground : fill,
    });
    assert.ok(contrast >= 4.5, `${where} ${contrast}`);
  });
}

test("the number on a copy and on a point inside is readable on its fill", () => {
  [...new Set([...INK_THEMES, ...paintThemes])].forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [109, 120, 143].forEach((frame) => {
      _assertKeysAreReadable({
        markup: draw({ input: BUFFER_INPUTS.default, frame, themeName }),
        ground,
        where: `${themeName} f${frame}`,
      });
    });
  });
});

test("a number stays readable on an accent close to the ground", () => {
  const { ground } = getTheme("classic").semantic.color;
  ["#24343f", "#ffffff40", "#ffffff"].forEach((accent) => {
    _assertKeysAreReadable({
      markup: renderToStaticMarkup(
        createElement(DistanceBufferEnvelope, {
          input: BUFFER_INPUTS.default,
          frame: 143,
          accent,
          id: "faint-accent",
        }),
      ),
      ground,
      where: accent,
    });
  });
});

test("points outside never stand out more than those inside", () => {
  [...INK_THEMES, "classic"].forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const markup = draw({
      input: BUFFER_INPUTS.default,
      frame: 143,
      themeName,
    });
    const getMost = (verdict: string): number => {
      return Math.max(
        ...getInks({ markup, mark: "data-judged" })
          .filter(({ data }) => {
            return data["data-judged"] === verdict;
          })
          .map(({ color, opacity }) => {
            return getPaintedContrast({ fill: color, opacity, ground });
          }),
      );
    };
    // The least contrast that a line needs to be seen at all.
    const most = Math.max(getMost("inside"), 1.5);
    assert.ok(getMost("outside") <= most * 1.02, themeName);
    assert.ok(getMost("outside") >= 1.4, themeName);
  });
});

test("nothing leaves its place, however rough or thick the lines are", () => {
  ["rough-lines", "wildest-lines", "thickest-lines", "heavy-lines"].forEach(
    (themeName) => {
      BUFFER_INPUT_NAMES.forEach((name) => {
        [30, 45, 70, 100, 125, 143].forEach((frame) => {
          const markup = draw({
            input: BUFFER_INPUTS[name],
            frame,
            themeName,
          });
          getPaintedInkFromMarkup(markup).forEach((ink) => {
            const where = `${themeName} ${name} f${frame}`;
            const { left, right, top, bottom } = ink;
            const box = JSON.stringify(ink);
            assert.ok(left >= 34 && right <= 712, `${where} ${box}`);
            assert.ok(top >= 178 && bottom <= 592, `${where} ${box}`);
          });
        });
      });
    },
  );
});

test("an outline drawn by hand stays clear of the number in it", () => {
  ROUGH_THEMES.forEach((themeName) => {
    [60, 100].forEach((frame) => {
      const input = BUFFER_INPUTS.default;
      const markup = draw({ input, frame, themeName });
      const words = getWordsFromMarkup(markup);
      getCenters(input).forEach((center, index) => {
        const word = words.find((candidate) => {
          return (
            candidate.label === String(index + 1) &&
            Math.abs((candidate.left + candidate.right) / 2 - center.x) < 1
          );
        })!;
        const corner = Math.hypot(
          (word.right - word.left) / 2,
          (word.bottom - word.top) / 2,
        );
        const marks = markup.slice(markup.indexOf('<g data-plot-marks=""'));
        const reaches = [...marks.matchAll(/<path[^>]* d="([^"]*)"/g)]
          .flatMap(([, d]) => {
            return getSegmentsFromPath(d).flatMap(({ points }) => {
              return points;
            });
          })
          .map(({ x, y }) => {
            return Math.hypot(x - center.x, y - center.y);
          });
        const nearest = Math.min(...reaches);
        const where = `${themeName} f${frame} ${index + 1}`;
        assert.ok(nearest < 12, `${where} has an outline`);
        // Half of the heaviest outline of a small mark.
        assert.ok(nearest - 0.875 >= corner, `${where} ${nearest} ${corner}`);
      });
    });
  });
});

test("the buffer follows the theme", () => {
  assertFollowsSentinelTheme({
    request: {
      preset: "distance-buffer-envelope",
      schemaVersion: 1,
      input: BUFFER_INPUTS.default,
    },
    frames: [20, 50, 75, 92, 105, 116, 125, 143],
    marks: [
      "data-compass-arm",
      "data-buffer-circle",
      "data-judged",
      "data-ledger-token",
      "data-waiting-slot",
      "data-buffer-count",
    ],
  });
});
