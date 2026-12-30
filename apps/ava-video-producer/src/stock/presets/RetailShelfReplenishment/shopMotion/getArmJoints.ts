import type { Point } from "./getPointOnPath";

/** How far the upper arm goes sideways before it rises beside the head. */
const UPPER_ARM = { x: 24, y: -6 } as const;
/** A hand this far over the shoulder is raised past the person's head. */
const RAISED = { from: 20, over: 50 } as const;

/** A share from 0 to 1, whatever the numbers say. */
function _getShare(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/** The end of the upper arm: at the shoulder, or beside a raised head. */
function _getUpperArm({
  shoulder,
  hand,
}: Readonly<{ shoulder: Point; hand: Point }>): Point {
  const raise = _getShare((shoulder.y - hand.y - RAISED.from) / RAISED.over);
  // Twice the hand's distance, so that the elbow is out before the hand is.
  const reach = 2 * (hand.x - shoulder.x);
  const side = Math.sign(reach) * Math.min(UPPER_ARM.x, Math.abs(reach));
  return {
    x: shoulder.x + side * raise,
    y: shoulder.y + UPPER_ARM.y * raise,
  };
}

/**
 * The joints of a working arm, from the shoulder to the hand. It is a
 * straight arm in the open. A hand inside the shelf has its elbow at the open
 * end, so that the forearm lies along the row between two boards. A raised
 * arm passes beside the person's own head, and an arm over the basket reaches
 * down into it from above its rim.
 */
export function getArmJoints({
  shoulder,
  hand,
  gate,
  basket,
}: Readonly<{
  shoulder: Point;
  hand: Point;
  /** Where the elbow stays while the hand is inside the shelf. */
  gate: { x: number; opensTo: "left" | "right" };
  /** The heights between which a hand goes down into the basket. */
  basket?: { above: number; inside: number };
}>): Point[] {
  const upperArm = _getUpperArm({ shoulder, hand });
  const isInside = gate.opensTo === "right" ? hand.x < gate.x : hand.x > gate.x;
  if (isInside) {
    return [shoulder, upperArm, { x: gate.x, y: hand.y }, hand];
  }
  const middle = {
    x: (upperArm.x + hand.x) / 2,
    y: (upperArm.y + hand.y) / 2,
  };
  if (!basket) {
    return [shoulder, upperArm, middle, hand];
  }
  const { above, inside } = basket;
  const depth =
    _getShare((hand.y - above) / (inside - above)) *
    _getShare((shoulder.x - hand.x) / UPPER_ARM.x);
  const elbow = {
    x: middle.x + (hand.x - middle.x) * depth,
    y: middle.y + (above - middle.y) * depth,
  };
  return [shoulder, upperArm, elbow, hand];
}
