import { CALLOUT, ROW } from "../BarRace.constants";
import type { BarBox, LeaderLane } from "./raceGeometry.types";

/** Room a slanted leader leaves to the corner of a bar it passes. */
const CORNER_ROOM = 8;

/**
 * Where a leader may turn to its callout without crossing one other bar. The
 * answer changes little by little as the rows move: up to the other bar's end
 * while the leader is level with it, and back again once it is past.
 */
function _getKneeForBar({
  ownEnd,
  lane: { y, half },
  slotY,
  other,
}: Readonly<{
  ownEnd: number;
  lane: LeaderLane;
  slotY: number;
  other: BarBox;
}>): number {
  const pastEnd = Math.max(ownEnd, other.right + CORNER_ROOM);
  const [near, far] =
    slotY < y
      ? [y - other.bottom, y - other.top]
      : [other.top - y, other.bottom - y];
  if (far < 0) {
    // The other bar lies behind, on the side the leader turns away from.
    const share = 1 - Math.max(0, -far - half) / (ROW.height / 2);
    return ownEnd + (pastEnd - ownEnd) * Math.max(0, share);
  }
  const share = (near - CORNER_ROOM) / Math.abs(y - slotY);
  if (share <= 0) {
    return pastEnd;
  }
  // The slanted line has to meet the other row behind that bar's corner.
  return share < 1
    ? (other.right + CORNER_ROOM - CALLOUT.left * share) / (1 - share)
    : ownEnd;
}

/**
 * How far right a leader runs level in its lane before it turns to its
 * callout, so that it never crosses another bar. Read by `getRaceDrawing`.
 */
export function getLeaderKnee({
  ownEnd,
  others,
  ...leader
}: Readonly<{
  ownEnd: number;
  lane: LeaderLane;
  slotY: number;
  others: readonly BarBox[];
}>): number {
  return leader.lane.y === leader.slotY
    ? ownEnd
    : Math.max(
        ownEnd,
        ...others.map((other) => {
          return _getKneeForBar({ ownEnd, other, ...leader });
        }),
      );
}
