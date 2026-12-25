import { getPlaceObstacle } from "./getCarryObstacles";
import { getObstacleSpan } from "./getObstacleSpan";
import { getEvenPath, getRoundedRoute } from "./getSmoothPath";
import type { Obstacle, StagePoint } from "./coordinationPlan.types";

type Options = Readonly<{
  /** Where the route starts, turns and ends. */
  points: readonly StagePoint[];

  /** What the marker keeps clear of on it. */
  obstacles: readonly Obstacle[];

  /** The centers of the places the marker has no business with. */
  otherPlaces: readonly StagePoint[];
}>;

/** Where each turn may start to round, from the softest to a sharp one. */
const TURN_CUTS = [28, 18, 10, 5, 0] as const;

/** How far the marker rises over its route, highest first. */
const LIFT_HEIGHTS = [24, 18, 12, 6] as const;

/** Which shares of the route stay level before and after the rise. */
const LEVEL_SHARES = [0, 0.2, 0.35] as const;

/** Eases a share between 0 and 1, holding outside that range. */
function _getEased(share: number): number {
  const t = Math.min(1, Math.max(0, share));
  return t * t * (3 - 2 * t);
}

/** Checks whether the straight steps between points run into an obstacle. */
function _isCrossed({
  path,
  obstacles,
}: Readonly<{
  path: readonly StagePoint[];
  obstacles: readonly Obstacle[];
}>): boolean {
  return path.slice(1).some((to, index) => {
    return obstacles.some((obstacle) => {
      return getObstacleSpan({ from: path[index], to, obstacle }) > 0;
    });
  });
}

/** Raises the middle of a path, as a hand lifts something over a table. */
function _getRaisedPath({
  path,
  height,
  before,
  after,
}: Readonly<{
  path: readonly StagePoint[];
  height: number;
  before: number;
  after: number;
}>): readonly StagePoint[] {
  return getEvenPath(
    path.map((point, index) => {
      const share = index / (path.length - 1);
      const rise =
        _getEased((share - before) / 0.3) *
        _getEased((1 - after - share) / 0.3);
      return { x: point.x, y: point.y - height * rise };
    }),
  );
}

/**
 * Rounds and raises a route as far as there is room, without bringing the
 * marker over a place that the route itself goes around.
 */
export function getLiftedPath({
  points,
  obstacles,
  otherPlaces,
}: Options): readonly StagePoint[] {
  const passed = otherPlaces.map(getPlaceObstacle).filter((obstacle) => {
    return !_isCrossed({ path: points, obstacles: [obstacle] });
  });
  const isOpen = (path: readonly StagePoint[]) => {
    return !_isCrossed({ path, obstacles });
  };
  const isClear = (path: readonly StagePoint[]) => {
    return isOpen(path) && !_isCrossed({ path, obstacles: passed });
  };
  const rounded = TURN_CUTS.map((cut) => {
    return getEvenPath(getRoundedRoute(points, cut));
  });
  const level =
    rounded.find(isClear) ??
    rounded.find(isOpen) ??
    rounded[rounded.length - 1];
  const raised = LIFT_HEIGHTS.flatMap((height) => {
    return LEVEL_SHARES.flatMap((before) => {
      return LEVEL_SHARES.map((after) => {
        return { height, before, after };
      });
    });
  }).find((lift) => {
    return isClear(_getRaisedPath({ path: level, ...lift }));
  });
  return raised ? _getRaisedPath({ path: level, ...raised }) : level;
}
