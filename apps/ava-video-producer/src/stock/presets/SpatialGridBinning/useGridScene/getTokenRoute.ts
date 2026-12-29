import type { RoutePoint } from "../../../primitives/RoutePath/getRoutePointFromProgress";

/** How far before and after a turn a token leaves its straight line. */
const TURN = 14;
const NUM_TURN_PARTS = 5;

function _getPointToward({
  from,
  to,
}: Readonly<{ from: RoutePoint; to: RoutePoint }>): RoutePoint {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const share = length === 0 ? 0 : Math.min(TURN / length, 0.5);
  return {
    x: from.x + (to.x - from.x) * share,
    y: from.y + (to.y - from.y) * share,
  };
}

/** Points along the round turn that replaces a corner. */
function _getTurn([before, corner, after]: readonly [
  RoutePoint,
  RoutePoint,
  RoutePoint,
]): RoutePoint[] {
  const start = _getPointToward({ from: corner, to: before });
  const end = _getPointToward({ from: corner, to: after });
  return Array.from({ length: NUM_TURN_PARTS + 1 }, (_, part) => {
    const at = part / NUM_TURN_PARTS;
    const [first, middle, last] = [(1 - at) ** 2, 2 * at * (1 - at), at ** 2];
    return {
      x: first * start.x + middle * corner.x + last * end.x,
      y: first * start.y + middle * corner.y + last * end.y,
    };
  });
}

/** A way along straight lines, with a round turn at each corner. */
export function getTokenRoute(corners: readonly RoutePoint[]): RoutePoint[] {
  return corners.flatMap((corner, index) => {
    const [before, after] = [corners[index - 1], corners[index + 1]];
    return before && after ? _getTurn([before, corner, after]) : [corner];
  });
}
