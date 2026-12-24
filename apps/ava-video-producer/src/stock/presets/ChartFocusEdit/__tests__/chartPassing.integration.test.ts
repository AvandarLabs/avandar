/** Labels on their way to the bars, on every quarter frame. */
import assert from "node:assert/strict";
import test from "node:test";
import { assertTextsStandFree } from "./chartClearance";
import {
  BUILT_IN_THEMES,
  getFrames,
  INPUTS,
  readFrame,
  themeNames,
} from "./chartStage";
import type { Input } from "../ChartFocusEdit.schema";

/** Every quarter frame of the move, where numbers pass the rules. */
const MOVE = getFrames({ from: 45, to: 80, step: 0.25 });

BUILT_IN_THEMES.concat(
  "wildest-lines",
  "tracked-everywhere",
  "tracked-studio-figures",
).forEach((themeName) => {
  test(`numbers pass the rules without touching them under ${themeName}`, () => {
    (["default", "endpoints", "long-numbers", "long-rows"] as const).forEach(
      (inputName) => {
        const input: Input = INPUTS[inputName];
        MOVE.forEach((frame) => {
          const drawn = readFrame({ frame, input, themeName });
          const name = `${inputName} f${frame}`;
          assertTextsStandFree({ drawn, input, name });
        });
      },
    );
  });
});

test("numbers and names move sideways only, in one direction", () => {
  themeNames.forEach((themeName) => {
    const input: Input = INPUTS.endpoints;
    const frames = getFrames({ from: 44, to: 100, step: 0.5 }).map((frame) => {
      return readFrame({ frame, input, themeName });
    });
    frames.slice(1).forEach((drawn, index) => {
      const earlier = frames[index];
      const name = `${themeName} f${44 + (index + 1) / 2}`;
      drawn.numbers.forEach(({ id, left, top }, row) => {
        const before = earlier.numbers[row];
        assert.ok(left <= before.left + 1e-6, `${name}: ${id} turns back`);
        assert.ok(Math.abs(top - before.top) < 1e-6, `${name}: ${id} rises`);
      });
      drawn.names.forEach(({ id, left, top }, row) => {
        const before = earlier.names[row];
        assert.ok(left >= before.left - 1e-6, `${name}: ${id} turns back`);
        assert.ok(Math.abs(top - before.top) < 1e-6, `${name}: ${id} rises`);
      });
    });
  });
});
