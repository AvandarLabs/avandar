import { getSeatsAroundMarks } from "./getSeatsAroundMarks";
import { getSeatsInLine } from "./getSeatsInLine";
import type { GridName, Point } from "../registrationPlaces.constants";
import type { PlatedMark } from "./plateGeometryHelpers";

/** A row of plates beside its mark, and the line that joins the two. */
export type PlateSeat = {
  /** The upper left corner of the first plate. */
  corner: Point;
  /** From the mark to the plates, if they do not stand right next to it. */
  leader: readonly [from: Point, to: Point] | undefined;
};

type Mark = PlatedMark & { isNumbered: boolean };

/**
 * Where the numbers stand that have no room in their marks. They cover no
 * mark, no other number and no leader, stay inside the grid, and are as close
 * to their mark as all that allows. Undefined for a mark with its number
 * inside.
 */
export function getPlateSeats({
  marks,
  grid,
}: Readonly<{ marks: readonly Mark[]; grid: GridName }>): Array<
  PlateSeat | undefined
> {
  const open = marks.filter(({ isNumbered }) => {
    return !isNumbered;
  });
  const seats =
    open.length > 0
      ? (getSeatsAroundMarks({ open, marks, grid }) ??
        getSeatsInLine({ open, marks, grid }))
      : undefined;
  return marks.map((mark) => {
    const seat = seats?.[open.indexOf(mark)];
    return (
      seat && {
        corner: { x: seat.box.left, y: seat.box.top },
        leader: seat.leader,
      }
    );
  });
}
