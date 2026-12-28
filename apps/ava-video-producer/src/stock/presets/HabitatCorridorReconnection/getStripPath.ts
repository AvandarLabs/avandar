import type { RoutePoint } from "../../primitives/RoutePath/getRoutePointFromProgress";

/** The direction across a line from one point to another. */
function _getNormal({
  from,
  to,
}: Readonly<{ from: RoutePoint; to: RoutePoint }>): RoutePoint {
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const length = Math.hypot(dx, dy);
  return { x: -dy / length, y: dx / length };
}

/**
 * The outline of a strip of even width along a route. Both of its sides turn
 * at one corner for each point, so the strip keeps its width in the bends.
 */
export function getStripPath({
  route,
  halfWidth,
}: Readonly<{ route: readonly RoutePoint[]; halfWidth: number }>): string {
  const normals = route.slice(1).map((point, index) => {
    return _getNormal({ from: route[index], to: point });
  });
  const offsets = route.map((_point, index) => {
    const before = normals[Math.max(0, index - 1)];
    const after = normals[Math.min(normals.length - 1, index)];
    const reach = halfWidth / (1 + before.x * after.x + before.y * after.y);
    return {
      x: (before.x + after.x) * reach,
      y: (before.y + after.y) * reach,
    };
  });
  const getSide = (sign: 1 | -1): string[] => {
    return route.map(({ x, y }, index) => {
      return `${x + sign * offsets[index].x} ${y + sign * offsets[index].y}`;
    });
  };
  return `M ${[...getSide(1), ...getSide(-1).reverse()].join(" L ")} Z`;
}
