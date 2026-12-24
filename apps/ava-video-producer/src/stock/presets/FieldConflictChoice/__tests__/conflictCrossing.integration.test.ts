/** The chosen card passes in front, and no two texts ever share a place. */
import assert from "node:assert/strict";
import test from "node:test";
import {
  getOverlap,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  getChosenSides,
  getRow,
  INPUTS,
  MOTION_THEMES,
  readFrame,
  type Card,
  type ConflictFrame,
  type InputName,
} from "./conflictStage";

const RETAINED: InputName = "right winners on a rail";

/** What can be seen of one card, cut where another one covers it. */
function _getSeenInk({
  name,
  ink,
  card,
}: Readonly<{
  name: InputName;
  ink: ConflictFrame["ink"];
  card: Card;
}>): ConflictFrame["ink"] {
  const { fields, sources } = INPUTS[name];
  return ink.filter(({ data }) => {
    return (
      data["data-field"] === fields[card.row].id &&
      data["data-candidate-source"] === sources[card.source].id
    );
  });
}

/** The cards of decided rows that were not chosen, each with the chosen one. */
function _getPairs({
  name,
  cards,
}: Readonly<{ name: InputName; cards: readonly Card[] }>): Array<{
  card: Card;
  chosen: Card["box"];
}> {
  const sides = getChosenSides(name);
  return cards
    .filter(({ row, source }) => {
      return sides[row] >= 0 && sides[row] !== source;
    })
    .map((card) => {
      const chosen = getRow({ cards, row: card.row })[sides[card.row]].box;
      return { card, chosen };
    });
}

[
  ...MOTION_THEMES,
  "clear-colors",
  "widest-tracking-classic",
  "thickest-lines",
].forEach((themeName) => {
  test(`no text or card shows through another under ${themeName}`, () => {
    ([RETAINED, "open rows between"] as const).forEach((name) => {
      getQuarterFrames({ from: 56, to: 112 }).forEach((frame) => {
        const { texts, cards, ink } = readFrame({ name, frame, themeName });
        texts.forEach((text, index) => {
          texts.slice(index + 1).forEach((other) => {
            const pair = `${text.label} on ${other.label}`;
            assert.ok(
              !isOverlapping(text, other),
              `${name} f${frame}: ${pair}`,
            );
          });
        });
        _getPairs({ name, cards }).forEach(({ card, chosen }) => {
          _getSeenInk({ name, ink, card }).forEach((box) => {
            const shared = getOverlap(box, chosen);
            assert.equal(shared, undefined, `${name} f${frame}`);
          });
        });
      });
    });
  });
});

test("the words of a passed card are read only where they can be seen", () => {
  const cut = getQuarterFrames({ from: 56, to: 112 }).flatMap((frame) => {
    const { cards } = readFrame({ name: RETAINED, frame });
    return _getPairs({ name: RETAINED, cards })
      .filter(({ card }) => {
        return card.isClipped;
      })
      .map(({ card, chosen }) => {
        card.texts.forEach((text) => {
          const place = `f${frame}: ${text.label}`;
          assert.equal(getOverlap(text, chosen), undefined, place);
        });
        // Its heading, its source and its value, unless one is all covered.
        return card.texts.length < 3;
      });
  });
  assert.ok(cut.includes(true), "no word is ever covered");
});

test("a passed card stays in view wherever the chosen one leaves it free", () => {
  const name = RETAINED;
  getQuarterFrames({ from: 56, to: 112 }).forEach((frame) => {
    const { cards, ink } = readFrame({ name, frame });
    _getPairs({ name, cards }).forEach(({ card, chosen }) => {
      const covered = getOverlap(card.box, chosen);
      const free =
        card.box.right -
        card.box.left -
        (covered ? covered.right - covered.left : 0);
      const seen = _getSeenInk({ name, ink, card });
      const width =
        Math.max(
          0,
          ...seen.map(({ right }) => {
            return right;
          }),
        ) -
        Math.min(
          ...seen.map(({ left }) => {
            return left;
          }),
        );
      // The clip keeps up to 2 units beside the chosen card free.
      if (free > 4) {
        assert.ok(width >= free - 4, `f${frame} row ${card.row}: ${width}`);
      }
    });
  });
});
