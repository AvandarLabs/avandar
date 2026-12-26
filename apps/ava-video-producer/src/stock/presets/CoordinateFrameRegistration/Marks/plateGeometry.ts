import {
  GRID,
  type GridName,
  type Point,
} from "../registrationPlaces.constants";

/** The small ground that each number beside a mark stands on. */
export const PLATE = {
  /** With room for one digit in the widest type. */
  width: 14,
  /** With room above and below the digit. */
  height: 16,
} as const;
/** The least space between a plate and what it must not touch. */
export const CLEARANCE = 2;

/** The same from the plates to the frame of the grid. */
export const INSET = 2.5;
/** How much closer a leader is to its own mark than to one that overlaps it. */
const LEAST_LEAD = 0.5;
/** Up to this distance the plates belong to their mark without a line. */
const NEXT_TO = 4;
/** The space between two spots at which a leader is checked. */
const STEP = 1.5;

/** The edges of a row of plates on the stage. */
export type Box = { left: number; top: number; right: number; bottom: number };

/** What the search for free places needs to know of a mark. */
export type PlatedMark = {
  point: Point;
  reach: number;
  landmarks: readonly unknown[];
};

/** A row of plates for one mark, and the line that joins the two. */
export type Candidate = {
  box: Box;
  leader: readonly [from: Point, to: Point] | undefined;
  /** Spots along the leader. */
  path: Point[];
};

/** How far a point is from a box, or 0 inside it. */
function _getGap({
  x,
  y,
  box,
}: Readonly<Point & Readonly<{ box: Box }>>): number {
  return Math.hypot(
    Math.max(0, box.left - x, x - box.right),
    Math.max(0, box.top - y, y - box.bottom),
  );
}

function _areBoxesApart([one, other]: readonly [Box, Box]): boolean {
  return (
    one.left >= other.right + CLEARANCE ||
    other.left >= one.right + CLEARANCE ||
    one.top >= other.bottom + CLEARANCE ||
    other.top >= one.bottom + CLEARANCE
  );
}

/** Spots along a straight line, both of its ends included. */
function _getSpots([from, to]: readonly [Point, Point]): Point[] {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const numSteps = Math.max(1, Math.ceil(length / STEP));
  return Array.from({ length: numSteps + 1 }, (_, step) => {
    const share = step / numSteps;
    return {
      x: from.x + (to.x - from.x) * share,
      y: from.y + (to.y - from.y) * share,
    };
  });
}

/** A number between two others. */
export function getWithin({
  value,
  least,
  most,
}: Readonly<{ value: number; least: number; most: number }>): number {
  return Math.min(most, Math.max(least, value));
}

/** The plates in a box with the line that joins them to their mark. */
export function getCandidateFromBox({
  mark: { point, reach },
  box,
}: Readonly<{ mark: PlatedMark; box: Box }>): Candidate {
  const to = {
    x: getWithin({ value: point.x, least: box.left, most: box.right }),
    y: getWithin({ value: point.y, least: box.top, most: box.bottom }),
  };
  const length = Math.hypot(to.x - point.x, to.y - point.y);
  const share = Math.min(1, reach / Math.max(length, reach));
  const from = {
    x: point.x + (to.x - point.x) * share,
    y: point.y + (to.y - point.y) * share,
  };
  const leader = [from, to] as const;
  return length - reach > NEXT_TO
    ? { box, leader, path: _getSpots(leader) }
    : { box, leader: undefined, path: [] };
}

/** Whether plates lie in the grid, clear of its frame. */
export function isInGrid({
  box,
  grid,
}: Readonly<{ box: Box; grid: GridName }>): boolean {
  return (
    box.left >= GRID.left[grid] + INSET &&
    box.right <= GRID.left[grid] + GRID.size - INSET &&
    box.top >= GRID.top + INSET &&
    box.bottom <= GRID.top + GRID.size - INSET
  );
}

function _getDistance([one, other]: readonly [Point, Point]): number {
  return Math.hypot(one.x - other.x, one.y - other.y);
}

/** Whether plates touch no mark but their own. */
export function isBoxClearOfMarks({
  candidate: { box },
  others,
}: Readonly<{ candidate: Candidate; others: readonly PlatedMark[] }>): boolean {
  return others.every(({ point, reach }) => {
    return _getGap({ ...point, box }) >= reach + CLEARANCE;
  });
}

/**
 * Whether a leader clearly comes from its own mark. It keeps clear of the
 * others, or where they overlap its own mark, it is at least closer to that.
 */
export function isLeaderClearOfMarks({
  candidate: { path },
  mark,
  others,
}: Readonly<{
  candidate: Candidate;
  mark: PlatedMark;
  others: readonly PlatedMark[];
}>): boolean {
  return others.every(({ point, reach }) => {
    return path.every((spot) => {
      return (
        _getDistance([spot, point]) >=
        Math.min(
          reach + CLEARANCE,
          _getDistance([spot, mark.point]) + LEAST_LEAD,
        )
      );
    });
  });
}

/** Whether a leader keeps clear of plates that are not its own. */
function _isPathClear({
  path,
  box,
}: Readonly<Pick<Candidate, "path" | "box">>): boolean {
  return path.every((spot) => {
    return _getGap({ ...spot, box }) >= CLEARANCE;
  });
}

/** Whether two rows of plates and their leaders keep apart. */
export function isClearOfPlates([one, other]: readonly [
  Candidate,
  Candidate,
]): boolean {
  return (
    _areBoxesApart([one.box, other.box]) &&
    _isPathClear({ path: one.path, box: other.box }) &&
    _isPathClear({ path: other.path, box: one.box }) &&
    one.path.every((spot) => {
      return other.path.every(({ x, y }) => {
        return _getDistance([spot, { x, y }]) >= CLEARANCE;
      });
    })
  );
}
