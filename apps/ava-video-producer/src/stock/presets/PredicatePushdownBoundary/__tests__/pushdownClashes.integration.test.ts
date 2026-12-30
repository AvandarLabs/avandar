import assert from "node:assert/strict";
import test from "node:test";
import { listWordClashes } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  PUSHDOWN_INPUT_NAMES,
  PUSHDOWN_INPUTS,
  pushdownStage,
} from "./pushdownStage";

const { draw, paintThemes } = pushdownStage;

PUSHDOWN_INPUT_NAMES.forEach((name) => {
  test(`no words run into words, lines or the edge in any theme: ${name}`, () => {
    const input = PUSHDOWN_INPUTS[name];
    paintThemes.forEach((themeName) => {
      [37, 65, 87, 150].forEach((frame) => {
        const markup = draw({ frame, input, themeName });
        const clashes = listWordClashes({ markup });
        assert.deepEqual(clashes, [], `${themeName} f${frame}`);
      });
    });
  });
});
