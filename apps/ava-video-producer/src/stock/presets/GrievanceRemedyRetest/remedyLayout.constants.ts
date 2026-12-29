import type { Input } from "./GrievanceRemedyRetest.schema";

/** A place on the stage. */
export type Point = {
  /** From the left edge of the stage. */
  x: number;
  /** From the top edge of the stage. */
  y: number;
};

type ObjectKind = Input["object"]["kind"];

/** Where the people, the object and the worker's bag stand. */
export const FLOOR_Y = 500;

/** The size of both people. */
export const PERSON_SIZE = 130;

/** The shoulder of the person who has the problem. */
export const RESIDENT: Point = { x: 365, y: 432 };

/** The shoulder of the person who repairs. */
export const WORKER: Point = { x: 630, y: 432 };

/** The left and right side of the locker, and of the table with the lamp. */
export const OBJECT_SIDES = [410, 550] as const;

/** The middle of the bag that the parts come from. */
export const BAG: Point = { x: 578, y: 483 };

/**
 * The middle of the part that is replaced: the catch the locker's door falls
 * into, and the lamp's bulb. Both are apart from what the resident presses.
 */
export const PART_PLACES: Readonly<Record<ObjectKind, Point>> = {
  "locker-latch": { x: 493, y: 370 },
  "desk-lamp": { x: 480, y: 326 },
};

/** The resident's own slots for the complaint and for the answer. */
export const COMPLAINT: Point = { x: 312, y: 362 };

/** The middle of the shape in front of the resident's answer. */
export const ANSWER: Point = { x: 312, y: 486 };

/** Where a hand is that hangs down, seen from the shoulder. */
const RESTING_HAND: Point = { x: 27, y: 13.5 };

/** Where someone's free hand is. */
export function getRestingHand({
  shoulder,
  side,
}: Readonly<{ shoulder: Point; side: "left" | "right" }>): Point {
  const outward = side === "left" ? -1 : 1;
  return {
    x: shoulder.x + outward * RESTING_HAND.x,
    y: shoulder.y + RESTING_HAND.y,
  };
}
