import { getStrokeObstaclePolygons } from "../../../primitives/getStrokeObstacleBoxes";
import type { OutreachPoint } from "../OutreachHouseholdRevisitsTextGeometry";

type PolylinePolygonsOptions = {
  points: readonly OutreachPoint[];
  halfStroke: number;
  closed?: boolean;
};

/**
 * Returns convex stroked segment quads plus 4-vertex SVG miter quads (or
 * 3-vertex bevel fallbacks when `1 / sinHalfAngle > 4`) for a polyline.
 */
export function getOutreachPolylinePolygons(
  options: Readonly<PolylinePolygonsOptions>,
): Array<readonly OutreachPoint[]> {
  return getStrokeObstaclePolygons(options);
}
