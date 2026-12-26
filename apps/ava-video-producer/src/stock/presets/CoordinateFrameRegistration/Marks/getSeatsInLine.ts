import { prop } from "@avandar/utils";
import { GRID, type GridName } from "../registrationPlaces.constants";
import {
  CLEARANCE,
  getCandidateFromBox,
  getWithin,
  isBoxClearOfMarks,
  isClearOfPlates,
  isInGrid,
  isLeaderClearOfMarks,
  PLATE,
  type Candidate,
  type PlatedMark,
} from "./plateGeometry";

type Props = {
  /** The marks that need plates. */
  open: readonly PlatedMark[];
  /** All marks of the grid. */
  marks: readonly PlatedMark[];
  grid: GridName;
};

/** Where the plates line up, and how the leaders fan out to them. */
type Line = {
  /** Side by side under or over the marks, or on top of each other. */
  isRow: boolean;
  /** Toward higher or lower coordinates. */
  side: 1 | -1;
  distance: number;
  shift: number;
  /** How much the distance from the line counts in the order of the plates. */
  slant: number;
};

const DISTANCES = [10, 18, 28, 40, 56, 76, 100] as const;
const SHIFTS = [0, -10, 10, -22, 22, -38, 38, -60, 60] as const;
const SLANTS = [0, 0.4, -0.4, 1.5, -1.5] as const;

const LINES: readonly Line[] = DISTANCES.flatMap((distance) => {
  return SHIFTS.flatMap((shift) => {
    return SLANTS.flatMap((slant) => {
      return ([1, -1] as const).flatMap((side) => {
        return [true, false].map((isRow) => {
          return { isRow, side, distance, shift, slant };
        });
      });
    });
  });
});

/** A mark that needs plates, as seen from their line. */
type Place = {
  mark: PlatedMark;
  /** Its coordinate in the direction of the line. */
  along: number;
  /** Its coordinate away from the line. */
  across: number;
  /** The width of its plates. */
  width: number;
};

function _getSum(numbers: readonly number[]): number {
  return numbers.reduce((total, number) => {
    return total + number;
  }, 0);
}

/** The marks in the order in which their plates follow each other. */
function _getSortedPlaces({
  open,
  line: { isRow, slant },
}: Readonly<Pick<Props, "open"> & { line: Line }>): Place[] {
  return open
    .map((mark) => {
      const { x, y } = mark.point;
      const [along, across] = isRow ? [x, y] : [y, x];
      const width = mark.landmarks.length * PLATE.width;
      return { mark, along, across, width };
    })
    .sort((one, other) => {
      return (
        one.along + slant * one.across - (other.along + slant * other.across)
      );
    });
}

/** Where the line begins: around the middle of the marks, in the grid. */
function _getLineStart({
  places,
  size,
  grid,
  line: { isRow, shift },
}: Readonly<{
  places: readonly Place[];
  size: number;
  grid: GridName;
  line: Line;
}>): number {
  const start = isRow ? GRID.left[grid] : GRID.top;
  const middle = _getSum(places.map(prop("along"))) / places.length;
  return getWithin({
    value: middle + shift - size / 2,
    least: start + 2 * CLEARANCE,
    most: start + GRID.size - size - CLEARANCE,
  });
}

/** The plates of all marks along one line, in the order of the marks. */
function _getSeats({
  open,
  grid,
  line,
}: Readonly<Omit<Props, "marks"> & { line: Line }>): Candidate[] {
  const { isRow, side, distance } = line;
  const places = _getSortedPlaces({ open, line });
  const sizes = places.map(({ width }) => {
    return (isRow ? width : PLATE.height) + CLEARANCE;
  });
  const start = _getLineStart({ places, size: _getSum(sizes), grid, line });
  const outermost = Math.max(
    ...places.map(({ across }) => {
      return side * across;
    }),
  );
  const edge = side * (outermost + distance);
  return open.map((mark) => {
    const rank = places.findIndex((place) => {
      return place.mark === mark;
    });
    const { width } = places[rank];
    const before = start + _getSum(sizes.slice(0, rank));
    const near = side === 1 ? edge : edge - (isRow ? PLATE.height : width);
    const [left, top] = isRow ? [before, near] : [near, before];
    return getCandidateFromBox({
      mark,
      box: { left, top, right: left + width, bottom: top + PLATE.height },
    });
  });
}

/**
 * Plates for marks that crowd at an edge: in a row or a column a little way
 * into the grid, with the leaders fanned out so that they do not cross.
 */
export function getSeatsInLine({
  open,
  marks,
  grid,
}: Readonly<Props>): Candidate[] | undefined {
  const free = LINES.map((line) => {
    return _getSeats({ open, grid, line });
  }).filter((seats) => {
    return seats.every((candidate) => {
      return (
        isInGrid({ box: candidate.box, grid }) &&
        isBoxClearOfMarks({ candidate, others: marks })
      );
    });
  });
  const clear = free.find((seats) => {
    return seats.every((candidate, index) => {
      const mark = open[index];
      const others = marks.filter((other) => {
        return other !== mark;
      });
      return (
        isLeaderClearOfMarks({ candidate, mark, others }) &&
        seats.slice(index + 1).every((other) => {
          return isClearOfPlates([candidate, other]);
        })
      );
    });
  });
  // The numbers never cover anything, even if a leader has to.
  return clear ?? free[0];
}
