import assert from "node:assert/strict";
import test from "node:test";
import { listWordClashes } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { getMarkupWithoutHandDrawnLines } from "../../SpatialGridBinning/__tests__/listStruckWords";
import {
  AQUIFER_INPUT_NAMES,
  AQUIFER_INPUTS,
  drawAquifer,
  getPaintThemesForInput,
} from "./aquiferStage";

AQUIFER_INPUT_NAMES.forEach((name) => {
  test(`no words run into words, lines or the planner: ${name}`, () => {
    const input = AQUIFER_INPUTS[name];
    getPaintThemesForInput(name).forEach((themeName) => {
      [20, 50, 100, 130].forEach((frame) => {
        const markup = getMarkupWithoutHandDrawnLines(
          drawAquifer({ frame, input, themeName }),
        );
        // A key number stands inside its own ring.
        const clashes = listWordClashes({
          markup: markup.replaceAll(
            /<circle[^>]*data-ownership-key[^>]*><\/circle>/g,
            "",
          ),
          isMark: ({ data }) => {
            return data["data-tank"] !== undefined;
          },
        });
        assert.deepEqual(clashes, [], `${themeName} f${frame}`);
      });
    });
  });
});
