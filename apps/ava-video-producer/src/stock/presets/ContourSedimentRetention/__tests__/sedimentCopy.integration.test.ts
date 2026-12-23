/** Every word is whole, clear of its neighbors, and large enough to read. */
import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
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

test("copy shrinks only when it would not fit", () => {
  const { drawn } = getSedimentFacts({ frame: 150, input: INPUTS.dense });
  const sizes = drawn.texts.map(({ fontSize }) => {
    return fontSize;
  });
  assert.ok(Math.min(...sizes) >= 12, `${sizes}`);
  assert.ok(Math.max(...sizes) <= 28, `${sizes}`);
});
