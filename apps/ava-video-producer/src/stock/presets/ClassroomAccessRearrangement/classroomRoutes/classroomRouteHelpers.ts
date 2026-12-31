import { valGt } from "@avandar/utils";
import type { Point } from "../../../graphics-common/graphicCommon.types";

/** A rounded corner: a curve between two points that bends toward a third. */
type Turn = { from: Point; corner: Point; to: Point };

/** A way through the room: straight stretches joined by rounded corners. */
export type Route = {
  start: Point;
  turns: readonly Turn[];
  end: Point;
  /** Points along the way, close enough together to walk straight between. */
  steps: readonly Point[];
  /** How far along the way each of those points is. */
  distances: readonly number[];
};

type Corner = Point & {
  /** How far before the corner the curve sets out, where there is room. */
  radius: number;
};

/** The points a curve is walked in. */
const STEPS_PER_TURN = 12;

type Stretch = { from: Point; to: Point };

function _getDistance({ from, to }: Readonly<Stretch>): number {
  return Math.hypot(to.x - from.x, to.y - from.y);
}

/** The point some units from one point on the way to another. */
function _getPointToward({
  from,
  to,
  distance,
}: Readonly<Stretch & Readonly<{ distance: number }>>): Point {
  const share = distance / _getDistance({ from, to });
  return {
    x: from.x + (to.x - from.x) * share,
    y: from.y + (to.y - from.y) * share,
  };
}

/** A curve takes at most half of the stretches beside it. */
function _getTurn({
  before,
  corner,
  after,
}: Readonly<{ before: Point; corner: Corner; after: Point }>): Turn {
  const distance = Math.min(
    corner.radius,
    _getDistance({ from: before, to: corner }) / 2,
    _getDistance({ from: corner, to: after }) / 2,
  );
  return {
    from: _getPointToward({ from: corner, to: before, distance }),
    corner: { x: corner.x, y: corner.y },
    to: _getPointToward({ from: corner, to: after, distance }),
  };
}

function _getTurnSteps({ from, corner, to }: Readonly<Turn>): Point[] {
  return Array.from({ length: STEPS_PER_TURN + 1 }, (_, step) => {
    const t = step / STEPS_PER_TURN;
    const [first, middle, last] = [(1 - t) ** 2, 2 * t * (1 - t), t ** 2];
    return {
      x: first * from.x + middle * corner.x + last * to.x,
      y: first * from.y + middle * corner.y + last * to.y,
    };
  });
}

/**
 * The way from one point past some corners to another point, with every corner
 * rounded. Used for the learners, for the line of the approach, and for desks.
 */
export function makeRouteFromCorners({
  start,
  corners,
  end,
}: Readonly<{
  start: Point;
  corners: readonly Corner[];
  end: Point;
}>): Route {
  const turns = corners.map((corner, index) => {
    return _getTurn({
      before: corners[index - 1] ?? start,
      corner,
      after: corners[index + 1] ?? end,
    });
  });
  const steps = [start, ...turns.flatMap(_getTurnSteps), end];
  const distances = steps.slice(1).reduce<number[]>(
    (reached, to, index) => {
      const length = _getDistance({ from: steps[index], to });
      return reached.concat(reached[index] + length);
    },
    [0],
  );
  return { start, turns, end, steps, distances };
}

/** How long a way is. */
export function getRouteLength({ distances }: Route): number {
  return distances[distances.length - 1];
}

/** Where one is after some units of the way. */
export function getPointOnRoute({
  route: { steps, distances },
  distance,
}: Readonly<{ route: Route; distance: number }>): Point {
  const stepAhead = distances.findIndex(valGt(distance));
  if (stepAhead === 0) {
    return steps[0];
  }
  return stepAhead < 0
    ? steps[steps.length - 1]
    : _getPointToward({
        from: steps[stepAhead - 1],
        to: steps[stepAhead],
        distance: distance - distances[stepAhead - 1],
      });
}

/** The same way as the outline of a path. */
export function getPathFromRoute({
  start,
  turns,
  end,
}: Readonly<Pick<Route, "start" | "turns" | "end">>): string {
  return [
    `M${start.x} ${start.y}`,
    ...turns.map(({ from, corner, to }) => {
      return `L${from.x} ${from.y} Q${corner.x} ${corner.y} ${to.x} ${to.y}`;
    }),
    `L${end.x} ${end.y}`,
  ].join(" ");
}
