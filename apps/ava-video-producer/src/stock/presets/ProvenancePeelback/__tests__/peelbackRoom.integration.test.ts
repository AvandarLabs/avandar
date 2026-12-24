/** Every word stays on its own sheet, under every theme and input. */
import assert from "node:assert/strict";
import test from "node:test";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import {
  getOverlap,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  getInk,
  getSelectedIndex,
  INPUT_NAMES,
  INPUTS,
  readFrame,
  themeNames,
} from "./peelbackStage";
import type { DrawnText } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import type { Input } from "../ProvenancePeelback.schema";

function _isInside({ inner, outer }: Readonly<Record<"inner" | "outer", Box>>) {
  return (
    inner.left >= outer.left &&
    inner.right <= outer.right &&
    inner.top >= outer.top &&
    inner.bottom <= outer.bottom
  );
}

/** Reports any text that leaves its sheet or runs into another text on it. */
function _assertRoomForWords({
  texts,
  sheet,
  place,
}: Readonly<{
  texts: readonly DrawnText[];
  sheet: Box;
  place: string;
}>): void {
  const boxes = texts.map(getLetterBoxFromDrawnText);
  boxes.forEach((box, index) => {
    const { label } = texts[index];
    assert.ok(_isInside({ inner: box, outer: sheet }), `${place}: ${label}`);
    boxes.slice(index + 1).forEach((other) => {
      assert.equal(getOverlap(box, other), undefined, `${place}: ${label}`);
    });
  });
}

/** How many texts the sources have to show. */
function _countWords({ sources, showLocators }: Readonly<Input>): number {
  return sources
    .flatMap(({ title, locator, excerpt }) => {
      return [title, excerpt, showLocators ? locator : ""];
    })
    .filter((word) => {
      return word.trim() !== "";
    }).length;
}

themeNames.forEach((themeName) => {
  test(`every word stays on its own sheet under ${themeName}`, () => {
    INPUT_NAMES.forEach((name) => {
      const read = readFrame({ name, frame: 150, themeName });
      const { claimTexts, claim, sourceTexts, sheets } = read;
      const place = `${name} claim`;
      _assertRoomForWords({ texts: claimTexts, sheet: claim, place });
      assert.equal(sourceTexts.length, _countWords(INPUTS[name]), name);
      sheets.forEach(({ box }, source) => {
        _assertRoomForWords({
          texts: sourceTexts.filter((text) => {
            return text.source === source;
          }),
          sheet: { ...box, bottom: Math.min(600, box.bottom) },
          place: `${name} source ${source}`,
        });
      });
    });
  });
});

themeNames.forEach((themeName) => {
  test(`the underline is as long as the first line it is for under ${themeName}`, () => {
    (["default", "widest fan of three", "changed"] as const).forEach((name) => {
      const { ink, sourceTexts } = readFrame({ name, frame: 150, themeName });
      const [underline] = getInk({ ink, name: "data-citation-underline" });
      const source = getSelectedIndex(name);
      const { excerpt } = INPUTS[name].sources[source];
      const cited = sourceTexts.find((text) => {
        return text.source === source && text.label === excerpt;
      })!;
      const isRough = /rough|wildest/.test(themeName);
      const slack = isRough ? 12 : 4;
      assert.ok(Math.abs(underline.left - cited.left) <= slack, name);
      const reach = Math.abs(underline.right - cited.right);
      assert.ok(reach <= slack + 0.12 * cited.width, `${name}: ${reach}`);
    });
  });
});
