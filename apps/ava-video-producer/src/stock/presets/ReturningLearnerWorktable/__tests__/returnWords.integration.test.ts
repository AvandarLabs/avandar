import assert from "node:assert/strict";
import test from "node:test";
import { listWordClashes } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { getMarkupWithoutHandDrawnLines } from "../../SpatialGridBinning/__tests__/listStruckWords";
import {
  drawReturn,
  getPaintThemesForInput,
  RETURN_INPUT_NAMES,
  RETURN_INPUTS,
} from "./returnStage";

RETURN_INPUT_NAMES.forEach((name) => {
  test(`no words run into words, lines or people: ${name}`, () => {
    const input = RETURN_INPUTS[name];
    getPaintThemesForInput(name).forEach((themeName) => {
      [14, 34, 41, 58, 80, 102, 105, 121, 150].forEach((frame) => {
        const clashes = listWordClashes({
          markup: getMarkupWithoutHandDrawnLines(
            drawReturn({ frame, input, themeName }),
          ),
          isMark: ({ data }) => {
            return data["data-table"] !== undefined;
          },
        });
        assert.deepEqual(clashes, [], `${themeName} f${frame}`);
      });
    });
  });
});
