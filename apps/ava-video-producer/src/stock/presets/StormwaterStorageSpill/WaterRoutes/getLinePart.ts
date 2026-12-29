import { valLt } from "@avandar/utils";

/** A point on the stage. */
export type Point = { x: number; y: number };

/** The painted part of a line, with an arrowhead on its last leg. */
export type LinePart = {
  /** The line, up to the back of the arrowhead. */
  body: Point[];
  /** The front of the line. */
  tip: Point;
  /** The way it points, as a step of length 1. */
  direction: Point;
  /** How much of the arrowhead is out, from 0 to 1. */
  head: number;
};

type Segment = { from: Point; direction: Point; length: number };

function _getSegments(points: readonly Point[]): Segment[] {
  return points.slice(1).map((to, index) => {
    const from = points[index];
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const direction = {
      x: (to.x - from.x) / length,
      y: (to.y - from.y) / length,
    };
    return { from, direction, length };
  });
}

function _getPointAlong({
  from,
  direction,
  distance,
}: Readonly<{ from: Point; direction: Point; distance: number }>): Point {
  return {
    x: from.x + distance * direction.x,
    y: from.y + distance * direction.y,
  };
}

/**
 * The part of a line that water has come along so far. The arrowhead grows
 * out of the start of the last leg, so it never flips at a corner and never
 * digs into the ground that an earlier leg runs along.
 */
export function getLinePart({
  points,
  progress,
  headLength,
}: Readonly<{
  points: readonly Point[];
  /** Above 0. The front always shows once the water is on its way. */
  progress: number;
  headLength: number;
}>): LinePart {
  const segments = _getSegments(points);
  const starts = segments.map((_, index) => {
    return segments.slice(0, index).reduce((sum, { length }) => {
      return sum + length;
    }, 0);
  });
  const lastIndex = segments.length - 1;
  const total = starts[lastIndex] + segments[lastIndex].length;
  const distance = Math.min(total, Math.max(headLength / 2, progress * total));
  // The first start is 0, so at least one of them is behind the front.
  const index =
    starts.filter(valLt(distance)).length - 1;
  const { from, direction } = segments[index];
  const along = distance - starts[index];
  const head = index === lastIndex ? Math.min(1, along / headLength) : 0;
  return {
    head,
    direction,
    tip: _getPointAlong({ from, direction, distance: along }),
    body: [
      ...points.slice(0, index + 1),
      _getPointAlong({ from, direction, distance: along - head * headLength }),
    ],
  };
}
