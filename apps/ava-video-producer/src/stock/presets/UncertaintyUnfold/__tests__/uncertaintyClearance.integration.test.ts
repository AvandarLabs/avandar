/** All copy is readable at once, whatever its length and the theme. */
import assert from "node:assert/strict";
import test from "node:test";
import {
  hasOverlap,
  hasStrokeInBox,
} from "../../RevisionRestore/__tests__/SvgInk";
import { THEME_NAMES } from "../../RevisionRestore/__tests__/themeStage";
import { getUncertaintyInk, INPUTS } from "./uncertaintyStage";

type Options = Parameters<typeof getUncertaintyInk>[0];

/** Asserts that every text is on the canvas, clear of all text and lines. */
function _assertReadable(options: Options): void {
  const { shapes, texts } = getUncertaintyInk(options);
  const context = JSON.stringify(options);
  texts.forEach((text, index) => {
    const { left, right, top, bottom, label } = text;
    assert.ok(
      left >= 0 && right <= 960 && top >= 0 && bottom <= 600,
      `${context}: "${label}" leaves the canvas`,
    );
    texts.slice(index + 1).forEach((other) => {
      assert.equal(
        hasOverlap(text, other),
        false,
        `${context}: "${label}" runs into "${other.label}"`,
      );
    });
    shapes.forEach((shape) => {
      const isCovered =
        hasStrokeInBox({ shape, box: text }) || hasOverlap(shape, text);
      assert.equal(
        isCovered,
        false,
        `${context}: ${shape.tag} ${JSON.stringify(shape.markers)} meets "${label}"`,
      );
    });
  });
}

THEME_NAMES.forEach((themeName) => {
  test(`no text meets another text or a mark under ${themeName}`, () => {
    Object.keys(INPUTS).forEach((inputName) => {
      [37, 90, 150].forEach((frame) => {
        _assertReadable({ frame, inputName, themeName });
      });
    });
  });
});
