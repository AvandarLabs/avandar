import assert from "node:assert/strict";
import test from "node:test";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import {
  getWordsFromMarkup,
  listWordClashes,
  type Word,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { assertFollowsSentinelTheme } from "../../PrivateCaseConversation/__tests__/assertFollowsSentinelTheme";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  chargeStage,
  DIFFERING_INPUTS,
  getMarkupWithoutWhitespaceMarks,
  MATCHED_INPUTS,
} from "./chargeStage";
import { getMarkedBox, getMarkedInk } from "./getMarkedInk";
import type { Input } from "../ChargeReferenceAlignment.schema";

const { draw, getTheme, paintThemes } = chargeStage;

function _findWord({
  markup,
  label,
  isLow = false,
}: Readonly<{ markup: string; label: string; isLow?: boolean }>): Word {
  const words = getWordsFromMarkup(markup).filter((word) => {
    return word.label === label && (!isLow || word.top > 360);
  });
  assert.equal(words.length, 1, label);
  return words[0];
}

test("the bracket joins the ends of the two bars, whichever is longer", () => {
  (["default", "lowerBill", "nearlyEqual", "noReference"] as const).forEach(
    (name) => {
      const markup = draw({ input: MATCHED_INPUTS[name], frame: 150 });
      const [billed, reference] = ["0", "1"].map((value) => {
        const rect = markup.match(
          new RegExp(`<rect data-amount-ruler="${value}"[^>]*>`),
        )![0];
        const [x, width] = ["x", "width"].map((attribute) => {
          return Number(rect.match(new RegExp(` ${attribute}="([^"]*)"`))![1]);
        });
        return x + width;
      });
      const bracket = getMarkedInk({
        markup,
        mark: { name: "data-difference-bracket" },
      });
      const middles = bracket
        .filter(({ bottom, top }) => {
          return bottom - top > 5;
        })
        .map(({ left, right }) => {
          return (left + right) / 2;
        });
      const ends = [billed, reference].sort((one, other) => {
        return one - other;
      });
      assert.ok(Math.abs(Math.min(...middles) - ends[0]) <= 1, name);
      assert.ok(Math.abs(Math.max(...middles) - ends[1]) <= 1, name);
    },
  );
});

test("the signed number stands under its bracket, right beside its words", () => {
  const cases = [
    { name: "default", number: "+24.00" },
    { name: "lowerBill", number: "-24.00" },
    { name: "noReference", number: "+84.00" },
  ] as const;
  cases.forEach(({ name, number }) => {
    const markup = draw({ input: MATCHED_INPUTS[name], frame: 150 });
    const bracket = getMarkedBox({
      markup,
      mark: { name: "data-difference-bracket" },
    })!;
    const word = _findWord({ markup, label: number });
    const middle = (word.left + word.right) / 2;
    assert.ok(middle > bracket.left && middle < bracket.right, name);
    assert.ok(word.top - bracket.bottom < 16, name);
    const words = _findWord({ markup, label: "Billed minus reference" });
    assert.ok(word.left - words.right < 30, name);
  });
});

test("each bar has its own name and amount right over it, from one zero", () => {
  paintThemes.forEach((themeName) => {
    const input = MATCHED_INPUTS.default;
    const markup = draw({ input, frame: 125, themeName });
    const lanes = [
      { name: "Billed line", amount: "84.00", value: "0" },
      { name: "Reference line", amount: "60.00", value: "1" },
    ].map(({ name, amount, value }) => {
      const bar = getMarkedBox({
        markup,
        mark: { name: "data-amount-ruler", value },
      })!;
      const words = [name, amount].map((label) => {
        return _findWord({ markup, label, isLow: true });
      });
      words.forEach((word) => {
        const where = `${themeName} ${word.label}`;
        assert.ok(word.bottom <= bar.top && bar.top - word.bottom < 14, where);
        assert.ok(word.left >= bar.left - 1, where);
      });
      return bar;
    });
    assert.equal(lanes[0].left, lanes[1].left);
    assert.ok(lanes[1].top > lanes[0].bottom);
    assert.equal([...markup.matchAll(/data-amount-zero/g)].length, 1);
  });
});

test("two amounts of different cases stand under their own panels", () => {
  const { input } = DIFFERING_INPUTS.changed;
  const markup = draw({ input, frame: 125 });
  [
    { name: "Billed line", amount: "84.00", source: "invoice" },
    { name: "Reference line", amount: "60.00", source: "reference" },
  ].forEach(({ name, amount, source }) => {
    const panel = getMarkedBox({
      markup,
      mark: { name: `data-${source}-window`, value: "quantity" },
    })!;
    [name, amount].forEach((label) => {
      const word = _findWord({ markup, label, isLow: true });
      assert.ok(word.left >= panel.left - 40 && word.right <= panel.right);
      assert.ok(word.top > panel.bottom);
    });
  });
});

const PLACED: Record<string, Input> = {
  default: MATCHED_INPUTS.default,
  minimum: MATCHED_INPUTS.minimum,
  dense: MATCHED_INPUTS.dense,
  lowerBill: MATCHED_INPUTS.lowerBill,
  noReference: MATCHED_INPUTS.noReference,
  equalAmounts: MATCHED_INPUTS.equalAmounts,
  twoDifferences: DIFFERING_INPUTS.twoDifferences.input,
  denseDiffering: DIFFERING_INPUTS.denseDiffering.input,
};

Object.entries(PLACED).forEach(([name, input]) => {
  test(`no words run into words, lines or the edge in any theme: ${name}`, () => {
    paintThemes.forEach((themeName) => {
      [12, 60, 77, 125].forEach((frame) => {
        const markup = getMarkupWithoutWhitespaceMarks(
          draw({ frame, input, themeName }),
        );
        const where = `${name} ${themeName} f${frame}`;
        const clashes = listWordClashes({
          markup,
          isMark: ({ data }) => {
            return data["data-amount-ruler"] !== undefined;
          },
        });
        assert.deepEqual(clashes, [], where);
      });
    });
  });
});

test("every word is readable on its own card in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [12, 77, 78, 115].forEach((frame) => {
      [
        MATCHED_INPUTS.default,
        MATCHED_INPUTS.amountsInFocus,
        DIFFERING_INPUTS.changed.input,
      ].forEach((input) => {
        const markup = draw({ frame, input, themeName });
        const where = `${themeName} f${frame}`;
        assert.deepEqual(listFaintWords({ markup, ground }), [], where);
      });
    });
  });
});

test("the focus makes its own part stronger and hides nothing", () => {
  const keys = MATCHED_INPUTS.default;
  const amounts = MATCHED_INPUTS.amountsInFocus;
  const getWords = (input: Input) => {
    return getWordsFromMarkup(draw({ input, frame: 125 }));
  };
  assert.deepEqual(getWords(keys), getWords(amounts));
  const [thin, thick] = [keys, amounts].map((input) => {
    const markup = draw({ input, frame: 125 });
    const mark = { name: "data-amount-ruler", value: "0" };
    const { top, bottom } = getMarkedBox({ markup, mark })!;
    return bottom - top;
  });
  assert.ok(thick > thin + 2);
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const getStrength = ({
      input,
      name,
    }: Readonly<{ input: Input; name: string }>): number => {
      const ink = getMarkedInk({
        markup: draw({ input, frame: 125, themeName }),
        mark: { name },
      });
      const marks = ink.filter(({ left, right, top, bottom }) => {
        // The outline of a cell, and the whole of a bar.
        const isCell = name.endsWith("window");
        return !isCell || Math.min(right - left, bottom - top) < 10;
      });
      return Math.max(
        ...marks.map(({ color, opacity }) => {
          return getPaintedContrast({ fill: color, opacity, ground });
        }),
      );
    };
    const cell = "data-invoice-window";
    const bar = "data-amount-ruler";
    assert.ok(
      getStrength({ input: keys, name: cell }) >=
        getStrength({ input: amounts, name: cell }),
      `${themeName} cells`,
    );
    assert.ok(
      getStrength({ input: keys, name: bar }) >= 1.5,
      `${themeName} bars`,
    );
  });
});

test("the marks of the comparison follow the theme", () => {
  [MATCHED_INPUTS.default, DIFFERING_INPUTS.changed.input].forEach(
    (input, index) => {
      assertFollowsSentinelTheme({
        request: {
          preset: "charge-reference-alignment",
          schemaVersion: 1,
          input,
        },
        frames: [20, 50, 77, 90, 120],
        marks:
          index === 0
            ? ["data-amount-ruler", "data-difference-bracket"]
            : ["data-mismatch-notch"],
      });
    },
  );
});
