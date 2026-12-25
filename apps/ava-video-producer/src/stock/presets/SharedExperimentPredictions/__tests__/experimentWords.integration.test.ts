import assert from "node:assert/strict";
import test from "node:test";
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
