import assert from "node:assert/strict";
import test from "node:test";
import { listWordClashes } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { SUBSCRIPTION_INPUTS, subscriptionStage } from "./subscriptionStage";

const { draw, paintThemes } = subscriptionStage;
const NAMES = ["default", "minimum", "dense", "changed", "middleFree"] as const;

NAMES.forEach((name) => {
  test(`no words run into words, lines or the edge in any theme: ${name}`, () => {
    const input = SUBSCRIPTION_INPUTS[name];
    paintThemes.forEach((themeName) => {
      [28, 45, 58, 69, 86, 88, 165].forEach((frame) => {
        const markup = draw({ frame, input, themeName });
        const clashes = listWordClashes({ markup });
        assert.deepEqual(clashes, [], `${themeName} f${frame}`);
      });
    });
  });
});
