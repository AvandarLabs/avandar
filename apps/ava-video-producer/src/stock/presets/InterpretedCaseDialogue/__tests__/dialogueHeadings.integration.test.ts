/** Every heading reaches over exactly the cards it names. */
import assert from "node:assert/strict";
import test from "node:test";
import { isDefined } from "@avandar/utils";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import {
  getDistance,
  getUnion,
  isInside,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  getInputNames,
  INPUTS,
  readFrame,
  themeNames,
  type DialogueFrame,
  type InputName,
  type Part,
} from "./dialogueStage";

type Drawing = { name: InputName; role: Part["role"]; themeName: string };

/** One role's heading as it is painted. */
type DrawnHeading = {
  parts: Box[];
  /** The mark of its role. */
  mark: Box;
  /** Its words. None on a blank heading. */
  words: Box[];
  /** The lines beside it, and any other paint level with its mark. */
  lines: Box[];
  /** The cards it stands over, from left to right. */
  cards: Box[];
  /** Every card and link, which it must leave clear. */
  neighbors: Box[];
};

/** How far a heading may stop short of a card's outer edge, for the link. */
const LINK_ROOM = 36;
/** Bare canvas around a heading, with room for hand-drawn lines. */
const HEADING_GAP = 4;
/** Bare canvas between the mark, the words and the lines of one heading. */
const PART_GAP = 4;

/** The outlines of all cards, or only of those of one role. */
function _getOutlines({
  cards,
  role,
}: Readonly<{
  cards: DialogueFrame["cards"];
  role?: Part["role"];
}>): Box[] {
  return cards.flatMap((card) => {
    return card.box && (role ?? card.role) === card.role ? [card.box] : [];
  });
}

/** All paint and words level with a role's mark, and what is around them. */
function _getHeading({
  name,
  role,
  themeName,
}: Readonly<Drawing>): DrawnHeading {
  const input = INPUTS[name];
  const { ink, texts, cards } = readFrame({ frame: 124, input, themeName });
  const outlines = _getOutlines({ cards });
  const isLink = ({ data }: (typeof ink)[number]): boolean => {
    return "data-card-link" in data;
  };
  const isMark = ({ data }: (typeof ink)[number]): boolean => {
    return data["data-role-mark"] === role && !("data-wording" in data);
  };
  const mark = getUnion(ink.filter(isMark))!;
  const isLevel = (part: Box): boolean => {
    const isInCard = outlines.some((card) => {
      return isInside(part, card);
    });
    return !isInCard && part.bottom > mark.top && part.top < mark.bottom;
  };
  const words = texts
    .filter(({ label }) => {
      return label.trim();
    })
    .map(getLetterBoxFromDrawnText)
    .filter(isLevel);
  const paint = ink.filter((part) => {
    return !isLink(part) && isLevel(part);
  });
  return {
    parts: [...paint, ...words],
    mark,
    words,
    lines: paint.filter((part) => {
      return !isMark(part);
    }),
    cards: _getOutlines({ cards, role }),
    neighbors: [...outlines, ...ink.filter(isLink)],
  };
}

function _assertAcrossRow(drawing: Readonly<Drawing>): void {
  const message = `${drawing.name} ${drawing.role}`;
  const { parts, words, cards } = _getHeading(drawing);
  const [first, second] = cards;
  const { left, right, bottom } = getUnion(parts)!;
  const text = getUnion(words);
  assert.ok(left <= first.left + LINK_ROOM, `${message}: from ${left}`);
  assert.ok(right >= second.right - LINK_ROOM, `${message}: to ${right}`);
  assert.ok(bottom < first.top && bottom < second.top, message);
  // Its words are over neither card alone.
  const middle = (first.left + second.right) / 2;
  const isCentered = !text || (text.left < middle && text.right > middle);
  assert.ok(isCentered, `${message}: words off the middle`);
  assert.equal(text === undefined, drawing.name === "blank-stacked", message);
}

function _assertClear(drawing: Readonly<Drawing>): void {
  const { parts, neighbors } = _getHeading(drawing);
  neighbors.forEach((neighbor) => {
    parts.forEach((part) => {
      const distance = getDistance(part, neighbor);
      const message = `${drawing.name} ${drawing.role}: ${distance}`;
      assert.ok(distance >= HEADING_GAP, message);
    });
  });
}

/** The mark, the words and each line of a heading leave each other clear. */
function _assertPartsApart(drawing: Readonly<Drawing>): void {
  const { mark, words, lines, cards } = _getHeading(drawing);
  const { left, right } = getUnion(cards)!;
  // Paired headings are level, so the other one's paint is found as well.
  const isOwn = (part: Box): boolean => {
    return part.left < right && part.right > left;
  };
  // A line drawn by hand is painted in several strokes.
  const [before, after] = [true, false].map((isBefore) => {
    return getUnion(
      lines.filter((line) => {
        return isOwn(line) && line.left < mark.left === isBefore;
      }),
    );
  });
  const parts = [mark, getUnion(words.filter(isOwn)), before, after].filter(
    isDefined,
  );
  parts.forEach((part, index) => {
    parts.slice(index + 1).forEach((other) => {
      const distance = getDistance(part, other);
      const message = `${drawing.name} ${drawing.role}: ${distance}`;
      assert.ok(distance >= PART_GAP, message);
    });
  });
}

themeNames.forEach((themeName) => {
  test(`no heading's mark, words and lines run into each other under ${themeName}`, () => {
    getInputNames(themeName).forEach((name) => {
      (["original", "interpreted"] as const).forEach((role) => {
        _assertPartsApart({ name, role, themeName });
      });
    });
  });

  test(`each row of stacked cards has one heading across both cards under ${themeName}`, () => {
    (["changed", "loose-stacked", "blank-stacked"] as const).forEach((name) => {
      (["original", "interpreted"] as const).forEach((role) => {
        _assertAcrossRow({ name, role, themeName });
        _assertClear({ name, role, themeName });
      });
    });
  });

  test(`each heading over paired cards is a plain label in its own column under ${themeName}`, () => {
    const [originals, echoes] = (["original", "interpreted"] as const).map(
      (role) => {
        return _getHeading({ name: "default", role, themeName });
      },
    );
    // Both stand side by side, so either one finds the paint of both.
    const columns = [originals, echoes].map(({ cards: [{ left, right }] }) => {
      const parts = originals.parts.filter((part) => {
        return part.left >= left - 3 && part.right <= right + 3;
      });
      assert.ok(parts.length > 1, "no heading");
      // Short words from the left, and no line after them.
      const heading = getUnion(parts)!;
      assert.ok(heading.left <= left + 6, `from ${heading.left}`);
      assert.ok(heading.right < (left + right) / 2, `to ${heading.right}`);
      return parts;
    });
    assert.equal(columns.flat().length, originals.parts.length);
  });
});
