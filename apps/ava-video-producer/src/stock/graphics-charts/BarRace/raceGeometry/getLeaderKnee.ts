import { CALLOUT, PLOT, ROW } from "../BarRace.constants";
import type { BarBox } from "./raceGeometry.types";

/** Room a slanted leader leaves to the corner of a bar it passes. */
const CORNER_ROOM = 8;

/**
 * How far right a leader has to run along its own row before it can turn
 * straight to its callout without crossing another bar of Period 01. Read
 * by `getRaceDrawing` for the hold at the start, when nothing moves yet.
 */
export function getLeaderKnee({
  own,
  others,
  slotY,
}: Readonly<{
  own: BarBox;
  others: readonly BarBox[];
  slotY: number;
}>): number {
  const y = own.top + ROW.height / 2;
  const isRising = slotY < y;
  const needed = others.flatMap(({ right, top, bottom }) => {
    // The edge of the other bar that the slanted line would meet first.
    const edge = isRising ? bottom + CORNER_ROOM : top - CORNER_ROOM;
    const share = (y - edge) / (y - slotY);
    if (slotY === y || share < 0 || share >= 1) {
      return [];
    }
    return [(right + CORNER_ROOM - CALLOUT.left * share) / (1 - share)];
  });
  return Math.min(
    PLOT.left + PLOT.unitLength * 100 + CORNER_ROOM,
    Math.max(own.right, ...needed),
  );
}
