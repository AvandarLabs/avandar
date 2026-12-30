import type { Point } from "../rehearsalLayout.constants";

/** How far to the side a hand is when the arm is stretched. */
const FULL_REACH = 45;
/** How far the elbow hangs under a stretched arm, and beside a folded one. */
const DROP = 11;
const SIDE = 17;

/**
 * The elbow of a right arm that works at the height of the shoulder. It hangs
 * a little under the arm. While the hand passes the body, the elbow goes out
 * to the right, so the arm never lies on the torso.
 */
export function getElbow({
  shoulder,
  hand,
}: Readonly<{ shoulder: Point; hand: Point }>): Point {
  const stretch = Math.min(1, Math.abs(hand.x - shoulder.x) / FULL_REACH);
  return {
    x: (shoulder.x + hand.x) / 2 + SIDE * (1 - stretch ** 2),
    y: (shoulder.y + hand.y) / 2 + DROP,
  };
}
