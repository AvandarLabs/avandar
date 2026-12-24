/** Cards pass one another without any text or card showing through. */
import assert from "node:assert/strict";
import test from "node:test";
import { isOverlapping } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  readFrame,
  type DuplicateFrame,
  type InputName,
} from "./duplicateStage";

const NAMES: readonly InputName[] = [
  "stacks of three",
  "pairs of three",
  "changed",
];

/** Two texts, or a text and a card in front of it, in one place. */
function _findClash({ texts, cards }: DuplicateFrame): string | undefined {
  const pieces = texts.flatMap((text, index) => {
    return text.pieces.map((piece) => {
      return { piece, text, index };
    });
  });
  const clash = pieces.find(({ piece, index, text }) => {
    const isOnText = pieces.some((other) => {
      return other.index > index && isOverlapping(piece, other.piece);
    });
    const isUnderCard = cards.some(({ box, depth }) => {
      return depth > text.depth && isOverlapping(piece, box);
    });
    return isOnText || isUnderCard;
  });
  return clash?.text.label;
}

/** Every hole in a card has the place of a card in front of it. */
function _assertHolesAreCovered({
  cards,
  place,
}: Readonly<{ cards: DuplicateFrame["cards"]; place: string }>): void {
  cards.forEach(({ holes, id }, index) => {
    holes.forEach((hole) => {
      const isCovered = cards.slice(index + 1).some(({ box }) => {
        return (["left", "top", "right", "bottom"] as const).every((side) => {
          return Math.abs(box[side] - hole[side]) < 1e-6;
        });
      });
      assert.ok(isCovered, `${place}: a hole in ${id}`);
    });
  });
}

["classic", "clear-colors", "avandar", "anticipating-travel"].forEach(
  (themeName) => {
    NAMES.forEach((name) => {
      test(`nothing shows through in ${name} under ${themeName}`, () => {
        getQuarterFrames({ from: 60, to: 118 })
          .filter((frame) => {
            return themeName === "classic" || frame % 0.5 === 0;
          })
          .forEach((frame) => {
            const drawn = readFrame({ name, frame, themeName });
            const place = `${name} f${frame}`;
            assert.equal(_findClash(drawn), undefined, place);
            _assertHolesAreCovered({ cards: drawn.cards, place });
          });
      });
    });
  },
);
