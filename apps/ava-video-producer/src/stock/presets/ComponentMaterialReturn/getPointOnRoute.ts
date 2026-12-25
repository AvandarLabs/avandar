import type { Point } from "./getMaterialBoardFromInput";

/** How long a route is, corner by corner. */
export function getRouteLength(route: readonly Point[]): number {
  return route.slice(1).reduce((sum, point, index) => {
    const { x, y } = route[index];
    return sum + Math.hypot(point.x - x, point.y - y);
  }, 0);
}

/** The point at a share of a route's length. */
export function getPointOnRoute({
  route,
  progress,
}: Readonly<{ route: readonly Point[]; progress: number }>): Point {
  const { point } = route.slice(1).reduce<{ left: number; point: Point }>(
    ({ left, point: reached }, to, index) => {
      const from = route[index];
      const length = getRouteLength([from, to]);
      const share = length > 0 ? Math.min(1, left / length) : 1;
      return left > 0
        ? {
            left: left - length,
            point: {
              x: from.x + (to.x - from.x) * share,
              y: from.y + (to.y - from.y) * share,
            },
          }
        : { left, point: reached };
    },
    { left: progress * getRouteLength(route), point: route[0] },
  );
  return progress >= 1 ? route[route.length - 1] : point;
}
