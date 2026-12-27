import assert from "node:assert/strict";
import test from "node:test";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  getPaintedInkFromMarkup,
  getUnion,
  isOverlapping,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  CLASS_BREAK_INPUT_NAMES,
  CLASS_BREAK_INPUTS,
  classBreakStage,
  getMarkValues,
} from "./classBreakStage";
import type { Input } from "../ChoroplethClassBreaks.schema";

const { draw, getTheme, paintThemes } = classBreakStage;

/** The boxes of everything painted under a mark, by the mark's value. */
function _getBoxes({
  markup,
  name,
}: Readonly<{ markup: string; name: string }>): Map<string, Box> {
  const ink = getPaintedInkFromMarkup(markup);
  const values = ink.flatMap(({ data }) => {
    const value = data[`data-${name}`];
    return value === undefined ? [] : [value];
  });
  return new Map(
    [...new Set(values)].map((value) => {
      const box = getUnion(
        ink.filter(({ data }) => {
          return data[`data-${name}`] === value;
        }),
      );
      assert.ok(box);
      return [value, box];
    }),
  );
}

function _getOnly(options: Parameters<typeof _getBoxes>[0]): Box {
  const [box] = [..._getBoxes(options).values()];
  assert.ok(box, options.name);
  return box;
}

/** The number at the mark, which stands between the zones and the scale. */
function _getNumber(markup: string): Box {
  const [text] = getMarkValues({ markup, name: "threshold-number" });
  const scale = _getOnly({ markup, name: "threshold" });
  const words = getWordsFromMarkup(markup).filter((word) => {
    return word.label === text && word.top > 394 && word.top < scale.top;
  });
  assert.equal(words.length, 1, text);
  return words[0];
}

/** A border that starts and ends on the outermost values of the scale. */
const ENDS: Input = {
  ...CLASS_BREAK_INPUTS.default,
  schemes: [
    { label: "Low", breaks: [0, 0.001, 10] },
    { label: "High", breaks: [0, 9.999, 10] },
  ],
};

test("the number stands over its mark, clear of zones and cards", () => {
  paintThemes.forEach((themeName) => {
    [CLASS_BREAK_INPUTS.dense, ENDS].forEach((input, index) => {
      [46, 60, 84, 95, 102].forEach((frame) => {
        const where = `${themeName} ${index} f${frame}`;
        const markup = draw({ frame, input, themeName });
        const number = _getNumber(markup);
        const mark = _getOnly({ markup, name: "threshold" });
        assert.ok(number.bottom <= mark.top, where);
        assert.ok(number.left < mark.right && number.right > mark.left, where);
        const others = [
          ..._getBoxes({ markup, name: "zone" }).values(),
          ..._getBoxes({ markup, name: "scheme-mark" }).values(),
        ];
        others.forEach((box) => {
          assert.ok(!isOverlapping(box, number), where);
          assert.ok(!isOverlapping(box, mark), where);
        });
      });
    });
  });
});

test("both parts of the scale meet at the mark", () => {
  [46, 60.3, 84, 95.6, 120].forEach((frame) => {
    const input = CLASS_BREAK_INPUTS.default;
    const markup = draw({ frame, input });
    const parts = _getBoxes({ markup, name: "class-part" });
    const mark = _getOnly({ markup, name: "threshold" });
    const [low, high] = [parts.get("low"), parts.get("high")];
    assert.ok(low && high);
    const center = (mark.left + mark.right) / 2;
    assert.ok(Math.abs(low.right - center) < 0.1, `f${frame}`);
    assert.ok(Math.abs(high.left - center) < 0.1, `f${frame}`);
  });
});

test("the current mark stands beside its card and never on a card", () => {
  paintThemes.forEach((themeName) => {
    const input = CLASS_BREAK_INPUTS.dense;
    [46, 70, 84, 95, 120].forEach((frame) => {
      const where = `${themeName} f${frame}`;
      const markup = draw({ frame, input, themeName });
      const mark = _getOnly({ markup, name: "scheme-mark" });
      const cards = [..._getBoxes({ markup, name: "scheme-card" }).values()];
      assert.equal(cards.length, 2, where);
      cards.forEach((card) => {
        assert.ok(!isOverlapping(card, mark), where);
      });
      const beside = frame === 46 ? cards[0] : cards[1];
      if (frame === 46 || frame === 120) {
        assert.ok(Math.abs(mark.top - beside.top) < 4, where);
        assert.ok(Math.abs(mark.bottom - beside.bottom) < 4, where);
      }
    });
  });
});

test("every word is readable in its zone and on its card", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    CLASS_BREAK_INPUT_NAMES.forEach((name) => {
      [46, 84, 165].forEach((frame) => {
        const input = CLASS_BREAK_INPUTS[name];
        const markup = draw({ frame, input, themeName });
        const where = `${themeName} ${name} f${frame}`;
        assert.deepEqual(listFaintWords({ markup, ground }), [], where);
      });
    });
  });
});
