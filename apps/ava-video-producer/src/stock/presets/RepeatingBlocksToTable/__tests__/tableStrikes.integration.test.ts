import assert from "node:assert/strict";
import test from "node:test";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { isOverlapping } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  getBoxesByMark,
  getCellTexts,
  getMarkValues,
  getStill,
  getTravelers,
} from "./readTable";
import {
  BUILT_IN_THEMES,
  getTurns,
  TABLE_INPUTS,
  tableStage,
  TRAVELING_INPUTS,
} from "./tableStage";
import type { Box } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import type { Input } from "../RepeatingBlocksToTable.schema";

const { draw, getTheme, paintThemes } = tableStage;

/** All that a value must not touch: words, names, heads and filled cells. */
function _getObstacles({
  still,
  input,
}: Readonly<{ still: string; input: Input }>): Array<[string, Box]> {
  const texts = getCellTexts(still);
  const [cells, heads, names] = [
    "data-output-cell",
    "data-output-field",
    "data-row-name",
  ].map((mark) => {
    return [...getBoxesByMark({ markup: still, mark })];
  });
  assert.equal(heads.length, input.fields.length);
  assert.equal(names.length, input.blocks.length);
  return [
    ...getWordsFromMarkup(still).map((word): [string, Box] => {
      return [`"${word.label}"`, word];
    }),
    ...heads.map(([id, box]): [string, Box] => {
      return [`head ${id}`, box];
    }),
    ...names.map(([id, box]): [string, Box] => {
      return [`name ${id}`, box];
    }),
    ...cells.filter(([key]) => {
      return texts[key] !== "";
    }),
  ];
}

/** Fails when a value of a section's turn touches something on its way. */
function _assertFreeWay({
  input,
  themeName,
  frames,
}: Readonly<{ input: Input; themeName: string; frames: number[] }>): void {
  const still = getStill(draw({ input, frame: frames[0], themeName }));
  const obstacles = _getObstacles({ still, input });
  frames.forEach((frame) => {
    const where = `${themeName} f${frame}`;
    const markup = draw({ input, frame, themeName });
    assert.equal(getStill(markup), still, `${where} only values move`);
    const travelers = [...getTravelers(markup)];
    assert.equal(travelers.length, input.fields.length, where);
    const strikes = travelers.flatMap(([key, box], index) => {
      assert.ok(box.right <= 960 && box.bottom <= 600, `${where} ${key}`);
      return [...obstacles, ...travelers.slice(index + 1)]
        .filter(([, other]) => {
          return isOverlapping(other, box);
        })
        .map(([name]) => {
          return `${key} strikes ${name}`;
        });
    });
    assert.deepEqual(strikes, [], where);
  });
}

TRAVELING_INPUTS.forEach((name) => {
  test(`a value on its way strikes no word, name, head or filled cell: ${name}`, () => {
    const input: Input = TABLE_INPUTS[name];
    BUILT_IN_THEMES.forEach((themeName) => {
      getTurns(input).forEach(({ from, last }) => {
        const frames = getQuarterFrames({ from, to: last - 0.25 });
        _assertFreeWay({ input, themeName, frames });
      });
    });
  });
});

test("a value clears its row's name in themes with thick lines", () => {
  ["heavy-lines", "wildest-lines", "thickest-lines"].forEach((themeName) => {
    assert.ok(paintThemes.includes(themeName), themeName);
    (["default", "threeByThree"] as const).forEach((name) => {
      const input: Input = TABLE_INPUTS[name];
      getTurns(input).forEach(({ from, last }) => {
        const frames = getQuarterFrames({ from, to: last - 0.25 });
        _assertFreeWay({ input, themeName, frames });
      });
    });
  });
});

/** How far apart a theme sets the letters of labels. */
function _getLetterSpacing(themeName: string): number {
  return getTheme(themeName).semantic.text.graphic.data.letterSpacing ?? 0;
}

test("a value on its way strikes nothing in any theme", () => {
  const seen = paintThemes.flatMap((themeName) => {
    return (["default", "threeByThree"] as const).map((name) => {
      const input: Input = TABLE_INPUTS[name];
      const markup = draw({ input, frame: 60, themeName });
      const [traveling, lit] = ["data-traveling-value", "data-lit-cell"].map(
        (mark) => {
          return getMarkValues({ markup, mark });
        },
      );
      if (traveling.length === 0) {
        // Only letters set far apart leave a value no free way.
        assert.ok(_getLetterSpacing(themeName) > 0, `${themeName} ${name}`);
        assert.equal(lit.length, 1, `${themeName} ${name} lights up both ends`);
        return "lit";
      }
      getTurns(input).forEach(({ from, last }) => {
        const frames = [from, from + 6, from + 9, last - 3, last - 1];
        _assertFreeWay({ input, themeName, frames });
      });
      return "traveling";
    });
  });
  assert.deepEqual([...new Set(seen)].sort(), ["lit", "traveling"]);
});
