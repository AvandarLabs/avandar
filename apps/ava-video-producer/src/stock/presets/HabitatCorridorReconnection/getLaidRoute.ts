import { getPointOnRoute } from "./getPointOnRoute";
import type { RoutePoint } from "../../primitives/RoutePath/getRoutePointFromProgress";

/**
 * The part of a route that is there after a share of its whole length: the
 * points it has passed and the place its front has come to.
 */
export function getLaidRoute({
  points,
  progress,
}: Readonly<{
  points: readonly RoutePoint[];
  progress: number;
}>): RoutePoint[] {
  if (progress >= 1) {
    return [...points];
  }
  const front = getPointOnRoute({ points, progress });
  const start = points[0];
  // No route here turns back, so a point nearer to the start is behind.
  const passed = points.filter((point) => {
    return Math.abs(point.x - start.x) < Math.abs(front.x - start.x);
  });
  return [...passed, front];
}
