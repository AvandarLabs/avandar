/** Every word is whole, clear of its neighbors, and large enough to read. */
import assert from "node:assert/strict";
import test from "node:test";
import { prop, propEq } from "@avandar/utils";
import {
  getBoxFromPoints,
  hasOverlap,
  isInkInBox,
  isInside,
  type Box,
} from "./SedimentPaint";
import { getSedimentFacts, INPUTS, THEME_NAMES } from "./sedimentStage";
import type { DrawnText } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";

const CANVAS = { left: 0, top: 0, right: 960, bottom: 600 };

const COPY_INPUTS = [
  "default",
  "dense",
  "long raw decimals",
  "words that wrap badly",
  "every optional text left empty",
];

function _getTextBox({ left, top, right, bottom }: DrawnText): Box {
  return getBoxFromPoints([
    { x: left, y: top },
    { x: right, y: bottom },
  ]);
}

THEME_NAMES.forEach((themeName) => {
  test(`no word touches another word or a mark: ${themeName}`, () => {
    COPY_INPUTS.forEach((name) => {
      [24, 60, 100, 150].forEach((frame) => {
        const { drawn } = getSedimentFacts({
          frame,
          input: INPUTS[name],
          themeName,
        });
        const context = `${name} f${frame}`;
        const texts = drawn.texts.filter(({ text }) => {
          return text.trim() !== "";
        });
        texts.forEach((text, index) => {
          const box = _getTextBox(text);
          assert.ok(
            isInside(box, CANVAS),
            `${context}: "${text.label}" leaves the canvas`,
          );
          texts.slice(index + 1).forEach((other) => {
            assert.ok(
              !hasOverlap(box, _getTextBox(other)),
              `${context}: "${text.label}" touches "${other.label}"`,
            );
          });
          drawn.shapes.forEach((shape) => {
            assert.ok(
              !isInkInBox({ shape, box }),
              `${context}: "${text.label}" touches ${JSON.stringify(shape.markers)}`,
            );
          });
        });
      });
    });
  });
});

test("Classic sets the default copy at sizes a small card can show", () => {
  const { copy } = INPUTS.default;
  const { drawn } = getSedimentFacts({ frame: 150, input: INPUTS.default });
  const getSize = (label: string) => {
    return drawn.texts.find(propEq("label", label))?.fontSize;
  };
  assert.equal(getSize(copy.disclaimer), 18);
  assert.equal(getSize("8 = 5 + 3 kg"), 24);
  ["8 kg", "5 kg", "3 kg"].forEach((amount) => {
    assert.equal(getSize(amount), 28, amount);
  });
  [copy.mobilized, copy.boundary, "Land steward"].forEach((label) => {
    assert.equal(getSize(label), 16, label);
  });
});

/** The size of each kind of copy at the end of one theme's clip. */
function _getSizes(themeName: string): Record<string, number | undefined> {
  const { copy, boundary } = INPUTS.default;
  const { drawn } = getSedimentFacts({
    frame: 150,
    input: INPUTS.default,
    themeName,
  });
  const getSize = (label: string) => {
    return drawn.texts.find(propEq("label", label))?.fontSize;
  };
  return {
    name: getSize(boundary.slopeLabel),
    exit: getSize(copy.boundary),
    term: getSize(copy.mobilized),
    amount: getSize("8 kg"),
    balance: getSize("8 = 5 + 3 kg"),
    disclaimer: getSize(copy.disclaimer),
  };
}

test("copy is set in the theme's own type steps where they fit", () => {
  assert.deepEqual(_getSizes("type-steps-nearby"), {
    name: 18,
    exit: 18,
    term: 18,
    amount: 24,
    balance: 20,
    disclaimer: 16,
  });
});

test("copy stays readable when the theme's type steps are tiny", () => {
  Object.entries(_getSizes("tiny-type-steps")).forEach(([kind, size]) => {
    assert.equal(size, 12, kind);
  });
});

[36, 40, 96].forEach((size) => {
  test(`a type step at ${size} px enlarges copy as far as it fits`, () => {
    const classic = _getSizes("classic");
    const grown = _getSizes(`font-step-md-at-${size}`);
    ["name", "exit"].forEach((kind) => {
      assert.ok(Number(grown[kind]) >= 20, `${kind} at ${grown[kind]}`);
    });
    assert.ok(
      Number(_getSizes(`font-step-xl-at-${size}`).disclaimer) > 18,
      "the disclaimer does not grow",
    );
    // These two rows are as high as their places at Classic's own size.
    ["6xl", "28"].forEach((step) => {
      const { amount, balance } = _getSizes(`font-step-${step}-at-${size}`);
      assert.deepEqual([amount, balance], [classic.amount, classic.balance]);
    });
  });
});

/** The heights between which each row of copy stands. */
const ROWS = [
  { name: "names", from: 0, to: 125, numTexts: 4 },
  { name: "terms", from: 455, to: 501, numTexts: 3 },
  { name: "amounts", from: 501, to: 540, numTexts: 3 },
];

test("texts of one row share one size, however long each of them is", () => {
  ["classic", "font-step-md-at-40", "font-step-28-at-40"].forEach(
    (themeName) => {
      ["default", "dense", "words that wrap badly"].forEach((name) => {
        const { drawn } = getSedimentFacts({
          frame: 150,
          input: INPUTS[name],
          themeName,
        });
        ROWS.forEach(({ name: row, from, to, numTexts }) => {
          const sizes = drawn.texts
            .filter(({ top, bottom }) => {
              return top >= from && bottom <= to;
            })
            .map(prop("fontSize"));
          const context = `${row} of ${name} under ${themeName}: ${sizes}`;
          assert.equal(sizes.length, numTexts, context);
          assert.equal(new Set(sizes).size, 1, context);
        });
      });
    },
  );
});

test("a word is never broken in two while a smaller size keeps it whole", () => {
  const name = "words that wrap badly";
  const input = INPUTS[name];
  const { drawn } = getSedimentFacts({ frame: 150, input });
  // The other texts hold a word too long for their column at any size.
  [
    input.copy.boundary,
    input.copy.mobilized,
    input.boundary.slopeLabel,
  ].forEach((label) => {
    const text = drawn.texts.find(propEq("label", label));
    assert.ok(text, label);
    assert.equal(text.lines.map(prop("text")).join(" "), label);
  });
});

test("copy shrinks only when it would not fit", () => {
  const { drawn } = getSedimentFacts({ frame: 150, input: INPUTS.dense });
  const sizes = drawn.texts.map(({ fontSize }) => {
    return fontSize;
  });
  assert.ok(Math.min(...sizes) >= 12, `${sizes}`);
  assert.ok(Math.max(...sizes) <= 28, `${sizes}`);
});
