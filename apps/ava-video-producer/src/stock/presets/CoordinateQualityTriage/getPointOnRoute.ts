import { getRoutePointFromProgress } from "../../primitives/RoutePath/getRoutePointFromProgress";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import type { Line, Point } from "./mapPlaces/mapPlaces.types";

/** Routes are measured in shares of the canvas width, both ways alike. */
const UNIT = STOCK_TEXT_CANVAS.width;

/** Where a key is after a share of its way, from 0 to 1. */
export function getPointOnRoute({
  route,
  progress,
}: Readonly<{ route: Line; progress: number }>): Point {
  if (progress === 1) {
    return route[route.length - 1];
  }
  const { x, y } = getRoutePointFromProgress({
    progress,
    points: route.map((corner) => {
      return { x: corner.x / UNIT, y: corner.y / UNIT };
    }),
  });
  return { x: x * UNIT, y: y * UNIT };
}
