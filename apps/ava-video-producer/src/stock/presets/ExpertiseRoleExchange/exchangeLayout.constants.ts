import type { Input } from "./ExpertiseRoleExchange.schema";

/** A place on the stage. */
export type Point = { x: number; y: number };

/** How large both people are drawn, as `PersonGlyph` counts it. */
export const PERSON_SIZE = 72;
/** Stage units for one unit of a person's own drawing. */
export const PERSON_SCALE = PERSON_SIZE / 48;
/** The height of both people's shoulders. */
export const SHOULDER_Y = 290;
/** An arm at rest, from the shoulder to the hand, as the glyph has it. */
const RESTING_ARM = { x: 10 * PERSON_SCALE, y: 5 * PERSON_SCALE };

/** The table that both people work at. */
export const TABLE = {
  /** The left end of the top. */
  left: 290,
  /** The right end of the top. */
  right: 675,
  /** The surface that things stand on. */
  top: 330,
  /** The lower edge of the top. */
  bottom: 356,
  /** How far in the legs stand, and where they end. */
  legs: { inset: 30, bottom: 380 },
};
/** The board that is passed. Its grip is in the middle of its front. */
export const BOARD = {
  /** From side to side. */
  width: 76,
  /** The upper edge. */
  top: 313,
  /** The lower edge, just over the table. */
  bottom: 327.5,
  /** The height of the grip's middle. */
  gripY: 320,
};
/** The line on which a tool lies on the board. */
export const TOOL_BASE_Y = 311;

/** Where a person sits, and where the board's grip is when it is theirs. */
export type Seat = {
  x: number;
  gripX: number;
  /** The side on which the other person sits: 1 for the right. */
  inward: 1 | -1;
};

/** From a seat to the grip of the board in front of it. */
const SEATS = {
  "side-by-side": { left: 350, right: 610, toGrip: 53 },
  "opposite-sides": { left: 270, right: 695, toGrip: 62 },
};

/** Both seats of an arrangement, from left to right. */
export function getSeats(
  arrangement: Input["tableArrangement"],
): readonly [Seat, Seat] {
  const { left, right, toGrip } = SEATS[arrangement];
  return [
    { x: left, gripX: left + toGrip, inward: 1 },
    { x: right, gripX: right - toGrip, inward: -1 },
  ];
}

/** The inner hand of a person whose arm hangs. */
export function getRestingHand({ x, inward }: Seat): Point {
  return { x: x + inward * RESTING_ARM.x, y: SHOULDER_Y + RESTING_ARM.y };
}

/** The middle between both seats, where the topic is named. */
export function getTableMiddle([left, right]: readonly [Seat, Seat]): number {
  return (left.x + right.x) / 2;
}
