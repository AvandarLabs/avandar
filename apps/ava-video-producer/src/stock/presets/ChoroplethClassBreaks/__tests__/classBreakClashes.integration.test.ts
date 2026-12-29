import assert from "node:assert/strict";
import test from "node:test";
import { listWordClashes } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  CLASS_BREAK_INPUT_NAMES,
  CLASS_BREAK_INPUTS,
  classBreakStage,
} from "./classBreakStage";

const { draw, paintThemes } = classBreakStage;

CLASS_BREAK_INPUT_NAMES.forEach((name) => {
  test(`no words run into words, lines or the edge in any theme: ${name}`, () => {
    const input = CLASS_BREAK_INPUTS[name];
    paintThemes.forEach((themeName) => {
      [46, 84, 95, 150].forEach((frame) => {
        const markup = draw({ frame, input, themeName });
        const clashes = listWordClashes({ markup });
        assert.deepEqual(clashes, [], `${themeName} f${frame}`);
      });
    });
  });
});
