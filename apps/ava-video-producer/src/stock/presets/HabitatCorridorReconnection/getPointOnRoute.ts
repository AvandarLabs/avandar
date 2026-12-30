import { getRoutePointFromProgress } from "../../primitives/RoutePath/getRoutePointFromProgress";
import type { RoutePoint } from "../../primitives/RoutePath/getRoutePointFromProgress";

/** Larger than any place on the stage, which the sampler takes as shares. */
const SCALE = 960;

/** The place on a route after a share of its whole length. */
export function getPointOnRoute({
  points,
  progress,
}: Readonly<{
  points: readonly RoutePoint[];
  progress: number;
}>): RoutePoint {
  const { x, y } = getRoutePointFromProgress({
    points: points.map((point) => {
      return { x: point.x / SCALE, y: point.y / SCALE };
    }),
    progress,
  });
  return { x: x * SCALE, y: y * SCALE };
}
