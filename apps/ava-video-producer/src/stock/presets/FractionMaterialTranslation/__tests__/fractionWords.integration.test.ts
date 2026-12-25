import assert from "node:assert/strict";
import test from "node:test";
import { listWordClashes } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { getMarkupWithoutHandDrawnLines } from "../../SpatialGridBinning/__tests__/listStruckWords";
import {
  drawFraction,
  FRACTION_INPUT_NAMES,
  FRACTION_INPUTS,
  getPaintThemesForInput,
} from "./fractionStage";

FRACTION_INPUT_NAMES.forEach((name) => {
  test(`no words run into words, desks or people: ${name}`, () => {
    const input = FRACTION_INPUTS[name];
    getPaintThemesForInput(name).forEach((themeName) => {
      [14, 43, 85, 92, 97, 103, 109, 150].forEach((frame) => {
        const clashes = listWordClashes({
          markup: getMarkupWithoutHandDrawnLines(
            drawFraction({ frame, input, themeName }),
          ),
          isMark: ({ data }) => {
            return (
              data["data-work-surface"] !== undefined ||
              data["data-fraction-learner"] !== undefined
            );
          },
        });
        assert.deepEqual(clashes, [], `${themeName} f${frame}`);
      });
    });
  });
});
