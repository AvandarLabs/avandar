import { getStrokeObstaclePolygons } from "../../../primitives/getStrokeObstacleBoxes";
import type { MobileClinicPoint } from "../MobileClinicRelocationTextGeometry";

type PolylinePolygonsOptions = {
  points: readonly MobileClinicPoint[];
  halfStroke: number;
  closed?: boolean;
};

/**
 * Returns convex stroked segment quads plus 4-vertex SVG miter quads (or
 * 3-vertex bevel fallbacks when `1 / sinHalfAngle > 4`) for a polyline.
 */
export function getMobileClinicPolylinePolygons(
  options: Readonly<PolylinePolygonsOptions>,
): Array<readonly MobileClinicPoint[]> {
  return getStrokeObstaclePolygons(options);
}
