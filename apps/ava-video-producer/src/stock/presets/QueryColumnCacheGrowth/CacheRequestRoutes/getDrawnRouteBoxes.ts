type Point = { x: number; y: number };
/** One straight, horizontal or vertical part of a route. */
type Leg = { from: Point; to: Point; length: number };
/** An SVG rectangle in canvas units. */
type RouteBox = { x: number; y: number; width: number; height: number };

function _getLegs(points: readonly Point[]): Leg[] {
  return points.slice(1).map((to, index) => {
    const from = points[index];
    const length = Math.abs(to.x - from.x) + Math.abs(to.y - from.y);
    return { from, to, length };
  });
}

/** The room of one leg up to a point on it, and not a unit further. */
function _getBox({
  from,
  tip,
  margin,
}: Readonly<{ from: Point; tip: Point; margin: number }>): RouteBox {
  const getSpan = (axis: "x" | "y"): { start: number; size: number } => {
    const direction = Math.sign(tip[axis] - from[axis]);
    const back = from[axis] - direction * margin;
    return direction === 0
      ? { start: from[axis] - margin, size: 2 * margin }
      : {
          start: Math.min(back, tip[axis]),
          size: Math.abs(tip[axis] - back),
        };
  };
  const [horizontal, vertical] = [getSpan("x"), getSpan("y")];
  return {
    x: horizontal.start,
    y: vertical.start,
    width: horizontal.size,
    height: vertical.size,
  };
}

/**
 * The part of the canvas a route has reached, one box per leg it has begun.
 * `RouteLine` cuts a hand-drawn route to it. Such a line is many strokes, and
 * a dash starts over on each of them, so a dash cannot draw it from its start
 * to its end.
 */
export function getDrawnRouteBoxes({
  points,
  progress,
  margin,
}: Readonly<{
  /** The route's start, its corners and its end, in the order it is drawn. */
  points: readonly Point[];
  /** How much of the route is drawn, from 0 to 1. */
  progress: number;
  /** Room for the line's ink on either side of a leg and behind its start. */
  margin: number;
}>): RouteBox[] {
  const legs = _getLegs(points);
  const getLength = (some: readonly Leg[]): number => {
    return some.reduce((sum, { length }) => {
      return sum + length;
    }, 0);
  };
  const drawn = progress * getLength(legs);
  return legs.flatMap(({ from, to, length }, index) => {
    const left = Math.min(length, drawn - getLength(legs.slice(0, index)));
    if (left <= 0) {
      return [];
    }
    const mix = (axis: "x" | "y"): number => {
      return from[axis] + ((to[axis] - from[axis]) * left) / length;
    };
    return [_getBox({ from, tip: { x: mix("x"), y: mix("y") }, margin })];
  });
}
