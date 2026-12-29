import { propEq } from "@avandar/utils";
import type { Input } from "./PeerContributionRecognition.schema";

/** A place on the stage. */
export type Point = { x: number; y: number };

function _getPlace([x, y]: readonly [number, number]): Point {
  return { x, y };
}

/** The shoulders of the maker and of the colleague who thanks them. */
export const SHOULDERS: {
  /** Whoever made the work, on the left. */
  maker: Point;
  /** Whoever thanks them, on the right. */
  colleague: Point;
} = { maker: { x: 150, y: 410 }, colleague: { x: 810, y: 410 } };

/** How large both people are, and what that makes of the glyph's own units. */
export const PERSON_SIZE = 76;
/** The scale of a person of that size. */
export const PERSON_SCALE = PERSON_SIZE / 48;

/** How far the middle of a head is over the shoulder. */
export const HEAD_RISE = 14 * PERSON_SCALE;

/** The hand of the colleague's near arm, when it hangs at rest. */
export const RESTING_HAND: Point = _getPlace([
  SHOULDERS.colleague.x - 10 * PERSON_SCALE,
  SHOULDERS.colleague.y + 5 * PERSON_SCALE,
]);

/** Where the thread of credit ends, just off the maker's near hand. */
export const CREDIT_END: Point = _getPlace([SHOULDERS.maker.x + 26, 416]);

/** The card of a piece of work. */
export const CARD: {
  /** The upper edge of every card. */
  top: number;
  /** The width of a card. */
  width: number;
  /** The height of a card. */
  height: number;
  /** The lower edge of every card. */
  bottom: number;
} = { top: 262, width: 160, height: 100, bottom: 362 };

/** How far a touch keeps from the round corner of a card. */
const CORNER_MARGIN = 4;

/** The left edge of a card: one work stands in the middle, two side by side. */
export function getCardLeft({
  index,
  numWorks,
}: Readonly<{ index: number; numWorks: number }>): number {
  return numWorks === 1 ? 400 : 300 + index * 220;
}

/** The place of the chosen work among all of them. */
export function getChosenIndex({
  contributions,
  focusedContributionId,
}: Readonly<Pick<Input, "contributions" | "focusedContributionId">>): number {
  return contributions.findIndex(propEq("id", focusedContributionId));
}

/**
 * Where a line from a side meets the edge of a card. It ends on that side.
 * Where another card stands in between, it passes under that one and ends on
 * the bottom edge, near the corner on its side.
 */
export function getContactPoint({
  index,
  numWorks,
  corner,
  side,
}: Readonly<{
  index: number;
  numWorks: number;
  /** The radius of the card's corners. */
  corner: number;
  side: "left" | "right";
}>): Point {
  const left = getCardLeft({ index, numWorks });
  const [edge, inward, isLast] =
    side === "right"
      ? [left + CARD.width, -1, index === numWorks - 1]
      : [left, 1, index === 0];
  const inset = corner + CORNER_MARGIN;
  return isLast
    ? { x: edge, y: CARD.bottom - inset }
    : { x: edge + inward * inset, y: CARD.bottom };
}
