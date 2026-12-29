import assert from "node:assert/strict";
import test from "node:test";
import {
  getWordContrastsFromMarkup,
  listFaintWords,
} from "./getWordContrastsFromMarkup";
import { INK_THEMES } from "./makeCardStage";
import { PICKER_INPUTS, pickerStage } from "./pickerStage";
import type { Input } from "../GroupedValuePicker.schema";

function _getFrame(options: {
  frame: number;
  input: Input;
  themeName: string;
}) {
  const { ground } = pickerStage.getTheme(options.themeName).semantic.color;
  return { markup: pickerStage.draw(options), ground };
}

test("every word is readable on what is painted under it in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    (["default", "missingWins", "tie", "sum"] as const).forEach((name) => {
      [84, 150].forEach((frame) => {
        const input = PICKER_INPUTS[name];
        assert.deepEqual(
          listFaintWords(_getFrame({ frame, input, themeName })),
          [],
          `${themeName} ${name} f${frame}`,
        );
      });
    });
  });
});

test("a record left out never stands out more than one that counts", () => {
  INK_THEMES.forEach((themeName) => {
    const input = PICKER_INPUTS.default;
    const words = getWordContrastsFromMarkup(
      _getFrame({ frame: 46, input, themeName }),
    );
    // The tile of the record without a value is the last of the four.
    const getStrongest = ({
      from,
      to,
    }: {
      from: number;
      to: number;
    }): number => {
      return Math.max(
        ...words
          .filter(({ left, top }) => {
            return top > 160 && top < 292 && left >= from && left < to;
          })
          .map(({ contrast }) => {
            return contrast;
          }),
      );
    };
    assert.ok(
      getStrongest({ from: 480, to: 624 }) <=
        getStrongest({ from: 48, to: 480 }),
      themeName,
    );
  });
});
