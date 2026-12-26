import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { ClassicTextMetrics } from "../../../../textMetrics/compatibility/ClassicTextMetrics/ClassicTextMetrics";
import { listWordClashes } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  getMarkupWithoutHandDrawnLines,
  listStruckWords,
} from "../../SpatialGridBinning/__tests__/listStruckWords";
import {
  drawExperiment,
  EXPERIMENT_INPUT_NAMES,
  EXPERIMENT_INPUTS,
  getPaintThemesForInput,
} from "./experimentStage";
import type { DrawnText } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";

/** The dashed box of a pennant is all around the number that stands in it. */
function _isOnPennant(clash: string): boolean {
  return /^"[1-4]" /.test(clash);
}

EXPERIMENT_INPUT_NAMES.forEach((name) => {
  test(`no words run into words, lines or learners: ${name}`, () => {
    const input = EXPERIMENT_INPUTS[name];
    getPaintThemesForInput(name).forEach((themeName) => {
      [14, 44, 53, 66, 90, 104, 150].forEach((frame) => {
        const markup = drawExperiment({ frame, input, themeName });
        const clashes = listWordClashes({
          markup: getMarkupWithoutHandDrawnLines(markup),
          isMark: ({ data }) => {
            return data["data-experiment-learner"] !== undefined;
          },
        });
        const isRough = markup.includes("data-rough-shape");
        assert.deepEqual(
          clashes.filter((clash) => {
            return !isRough || !_isOnPennant(clash);
          }),
          [],
          `${themeName} f${frame}`,
        );
        assert.deepEqual(listStruckWords(markup), [], `${themeName} f${frame}`);
      });
    });
  });
});

const BUILT_IN_THEMES = [
  "classic",
  "avandar",
  "figtree-studio",
  "inter-studio",
] as const;
const { default: usual } = EXPERIMENT_INPUTS;

/** The label at the end of the ruler, with the ball resting right by it. */
function _getEndLabel({
  unit,
  maximum = usual.track.maximum,
  themeName,
}: Readonly<{
  unit: string;
  maximum?: number;
  themeName: string;
}>): DrawnText {
  const input = {
    ...usual,
    observationDistance: maximum,
    track: { maximum, unit },
  };
  const markup = drawExperiment({ frame: 150, input, themeName });
  const clashes = listWordClashes({ markup });
  // The paint reader rounds each letter of Arial up to a whole pixel, so the
  // edge of the stage is checked with the widths of the letters instead.
  assert.deepEqual(
    clashes.filter((clash) => {
      return !clash.endsWith("is off the stage");
    }),
    [],
    `${themeName} ${unit}`,
  );
  const label = getDrawnStockPaintFromMarkup(markup).texts.find(
    propEq("label", `${maximum} ${unit}`),
  );
  assert.ok(label, `${themeName} ${unit}`);
  return label;
}

test("the unit at the end of the ruler is not broken inside a word", () => {
  BUILT_IN_THEMES.forEach((themeName) => {
    [
      "cm",
      "metres",
      "centimeters",
      "centimetres",
      "millimeters",
      "kilometers",
      "light-years",
      "paperclips",
    ].forEach((unit) => {
      const { lines } = _getEndLabel({ unit, themeName });
      const texts = lines.map(({ text = "" }) => {
        return text.trim();
      });
      assert.equal(texts.join(" "), `36 ${unit}`, `${themeName} ${unit}`);
    });
  });
});

test("the letters at the end of the ruler stay on the stage", () => {
  const themeNames = ["classic", "avandar", "classic-type-20-spaced-0.125"];
  themeNames.forEach((themeName) => {
    ["centimeters", "WWWWWWW", "WWWWWWWWWWWWWW", "mm mm mm mm mm"].forEach(
      (unit) => {
        [36, 100].forEach((maximum) => {
          const { attributes, left, fontSize, lines } = _getEndLabel({
            unit,
            maximum,
            themeName,
          });
          const spacing = Number(attributes["letter-spacing"] ?? 0);
          lines.forEach(({ text = "" }) => {
            const letters = ClassicTextMetrics.width({ text, fontSize: 1000 });
            const width =
              (letters * fontSize) / 1000 + (text.length - 1) * spacing;
            const where = `${themeName} ${maximum} ${text}`;
            assert.ok(left + width <= 960, `${where} ${left + width}`);
          });
        });
      },
    );
  });
});
