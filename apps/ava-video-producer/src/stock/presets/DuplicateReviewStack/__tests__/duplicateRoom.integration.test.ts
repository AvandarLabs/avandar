/** Every role and word is whole and in its place, under every theme. */
import assert from "node:assert/strict";
import test from "node:test";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import {
  getOverlap,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  INPUT_NAMES,
  INPUTS,
  MOTION_THEMES,
  PAIRS,
  readFrame,
  themeNames,
  type Card,
  type DuplicateFrame,
  type InputName,
} from "./duplicateStage";

/** The resolved cards of a frame with the role each has to have under it. */
function _getRoleRows({
  name,
  cards,
}: Readonly<{ name: InputName; cards: readonly Card[] }>): Array<{
  card: Card;
  role: string;
}> {
  const { groups, labels } = INPUTS[name];
  return cards.flatMap((card) => {
    const { retainedId } = groups.find(({ id }) => {
      return id === card.group;
    })!;
    const isRetained = card.id === retainedId;
    const role = isRetained ? labels.retained : labels.alternatives;
    return retainedId === null ? [] : [{ card, role }];
  });
}

/** The whole and uncovered role under a card. */
function _findRole({
  texts,
  card: { box },
  role,
}: Readonly<{
  texts: DuplicateFrame["texts"];
  card: Card;
  role: string;
}>): DuplicateFrame["texts"][number] | undefined {
  return texts.find(({ label, left, right, lines, pieces }) => {
    const distance = (lines[0].baselineY ?? 0) - box.bottom;
    const isBelow = distance >= 12 && distance <= 20;
    const isInColumn = left >= box.left && right <= box.right;
    const isWhole = pieces.length === 1;
    return label === role && isBelow && isInColumn && isWhole;
  });
}

[...new Set([...MOTION_THEMES, "clear-colors", "widest-tracking-classic"])]
  .sort()
  .forEach((themeName) => {
    test(`every role is whole under its card from f71 on under ${themeName}`, () => {
      const frames =
        themeName === "classic"
          ? getQuarterFrames({ from: 71, to: 110 })
          : [71, 72.25, 76, 80.75, 85, 91, 105, 150];
      PAIRS.forEach((name) => {
        [70.75, ...frames].forEach((frame) => {
          const { cards, texts } = readFrame({ name, frame, themeName });
          _getRoleRows({ name, cards }).forEach(({ card, role }) => {
            const found = _findRole({ texts, card, role });
            const place = `${name} f${frame}: ${card.id}`;
            assert.equal(found !== undefined, frame >= 71, place);
          });
        });
      });
    });
  });

/** Whether every seen part of a word is inside a box. */
function _isInside({ inner, outer }: Readonly<Record<"inner" | "outer", Box>>) {
  return (
    inner.left >= outer.left &&
    inner.right <= outer.right &&
    inner.top >= outer.top &&
    inner.bottom <= outer.bottom
  );
}

themeNames.forEach((themeName) => {
  test(`every word stays in its card and the picture under ${themeName}`, () => {
    INPUT_NAMES.forEach((name) => {
      [66, 150].forEach((frame) => {
        const { texts, cards } = readFrame({ name, frame, themeName });
        const picture = { left: 0, top: 0, right: 960, bottom: 600 };
        const seen = texts.flatMap((text) => {
          const letters = getLetterBoxFromDrawnText(text);
          return text.pieces.flatMap((piece) => {
            const box = getOverlap(piece, letters);
            return box ? [{ label: text.label, box }] : [];
          });
        });
        seen.forEach(({ label, box }, index) => {
          const place = `${name} f${frame}: ${label}`;
          assert.ok(_isInside({ inner: box, outer: picture }), place);
          seen.slice(index + 1).forEach((other) => {
            assert.equal(getOverlap(box, other.box), undefined, place);
          });
        });
        cards.forEach(({ box, texts: words, id }) => {
          words.forEach((word) => {
            const inner = getLetterBoxFromDrawnText(word);
            const place = `${name} f${frame} ${id}: ${word.label}`;
            assert.ok(_isInside({ inner, outer: box }), place);
          });
        });
      });
    });
  });
});

themeNames.forEach((themeName) => {
  test(`the line under the values crosses no word under ${themeName}`, () => {
    // A hand-drawn line strays this far from the one it stands for.
    const stray = /rough|wildest/.test(themeName) ? 3 : 0;
    PAIRS.forEach((name) => {
      const { ink, texts } = readFrame({ name, frame: 69, themeName });
      const lines = ink.filter(({ data, top, bottom }) => {
        // The band of a value is behind it, and much higher than the line.
        return "data-comparison-ruler" in data && bottom - top < 18;
      });
      assert.ok(lines.length > 0, name);
      lines.forEach(({ left, right, top, bottom }) => {
        const inkTop = top + stray;
        const inkBottom = Math.max(bottom - stray, inkTop + 0.5);
        const rail = { left, right, top: inkTop, bottom: inkBottom };
        texts.forEach((text) => {
          const word = getLetterBoxFromDrawnText(text);
          const place = `${name}: ${text.label}`;
          assert.equal(getOverlap(rail, word), undefined, place);
        });
      });
    });
  });
});
