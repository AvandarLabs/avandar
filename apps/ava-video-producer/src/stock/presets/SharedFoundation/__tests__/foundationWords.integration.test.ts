/** The words on both cards and on the base, as they are painted. */
import assert from "node:assert/strict";
import {
  isInside,
  isOverlapping,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  draw,
  getNames,
  getTheme,
  INPUTS,
  readFrame,
  testUnderEveryTheme,
  type InputName,
} from "./foundationStage";
import type { DrawnText } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";

/** Half of the outline a card has under a theme. */
function _getBorder(themeName: string): number {
  const { scale, default: line } = getTheme(themeName).semantic.stroke;
  return (scale * line) / 2;
}

/** The room inside each card's outline once it is up, and in the base. */
function _getRooms(themeName: string): Record<string, Box> {
  const border = _getBorder(themeName);
  const top = 140 + border;
  const bottom = 330 - border;
  return {
    first: { left: 80 + border, top, right: 440 - border, bottom },
    second: { left: 520 + border, top, right: 880 - border, bottom },
    base: { left: 86, top: 396, right: 874, bottom: 544 },
  };
}

function _assertClear({
  texts,
  place,
}: Readonly<{ texts: readonly DrawnText[]; place: string }>): void {
  texts.forEach((text, index) => {
    texts.slice(index + 1).forEach((other) => {
      const overlap = Math.min(text.bottom, other.bottom) - other.top;
      assert.ok(
        !isOverlapping(text, other),
        `${place}: ${text.label} and ${other.label} by ${overlap}`,
      );
    });
  });
}

function _assertInRooms({
  name,
  themeName,
  texts,
}: Readonly<{
  name: InputName;
  themeName: string;
  texts: readonly DrawnText[];
}>): void {
  const { approaches, sharedPrinciple } = INPUTS[name];
  const rooms = _getRooms(themeName);
  const [first, second] = approaches.map(({ label, distinction }) => {
    return [label, distinction];
  });
  [
    { room: rooms.first, words: first },
    { room: rooms.second, words: second },
    { room: rooms.base, words: [sharedPrinciple] },
  ].forEach(({ room, words }) => {
    texts
      .filter(({ label, left }) => {
        return words.includes(label) && left >= room.left - 200;
      })
      .filter(({ left, right }) => {
        return (
          (left + right) / 2 > room.left && (left + right) / 2 < room.right
        );
      })
      .forEach((text) => {
        assert.ok(
          isInside(text, room),
          `${name}: ${JSON.stringify([text.label, text.top, text.bottom, room])}`,
        );
      });
  });
}

testUnderEveryTheme(
  "no two texts touch and every one stays in its box",
  (themeName) => {
    getNames(themeName).forEach((name) => {
      const input = INPUTS[name];
      [14, 20, 28, 36, 44, 84, 150].forEach((frame) => {
        const { texts } = readFrame({ frame, input, themeName });
        _assertClear({ texts, place: `${name} f${frame}` });
        if (frame === 150) {
          _assertInRooms({ name, themeName, texts });
        }
      });
    });
  },
);

testUnderEveryTheme("both cards are whole at f44", (themeName) => {
  const { cards, texts, markup } = readFrame({
    frame: 44,
    input: INPUTS.default,
    themeName,
  });
  assert.doesNotMatch(markup, /NaN|Infinity/);
  cards.forEach((card, index) => {
    assert.ok(
      card.length > 0 &&
        card.every(({ opacity }) => {
          return opacity > 0.999;
        }),
      `card ${index}`,
    );
  });
  const labels = texts.map(({ label }) => {
    return label;
  });
  INPUTS.default.approaches.forEach(({ label, distinction }) => {
    assert.ok(labels.includes(label) && labels.includes(distinction), label);
  });
  [0, 30, 60, 90, 150].forEach((frame) => {
    const drawn = draw({ frame, input: INPUTS.default, themeName });
    assert.doesNotMatch(drawn, /NaN|Infinity/, `f${frame}`);
  });
});
