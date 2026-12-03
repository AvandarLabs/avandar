import { getStrokeObstaclePolygons } from "../../../primitives/getStrokeObstacleBoxes";
import type { MissedVisitPoint } from "../MissedVisitReconnectTextGeometry";

type PolylinePolygonsOptions = {
  points: readonly MissedVisitPoint[];
  halfStroke: number;
  closed?: boolean;
};

/**
 * Returns convex stroked segment quads plus 4-vertex SVG miter quads (or
 * 3-vertex bevel fallbacks when `1 / sinHalfAngle > 4`) for a polyline.
 */
export function getMissedVisitPolylinePolygons(
  options: Readonly<PolylinePolygonsOptions>,
): Array<readonly MissedVisitPoint[]> {
  return getStrokeObstaclePolygons(options);
}
