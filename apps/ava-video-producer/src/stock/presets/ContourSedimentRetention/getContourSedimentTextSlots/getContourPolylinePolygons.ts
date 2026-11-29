import { getStrokeObstaclePolygons } from "../../../primitives/getStrokeObstacleBoxes";
import type { ContourPoint } from "../ContourSedimentRetentionTextGeometry";

type PolylinePolygonsOptions = {
  points: readonly ContourPoint[];
  halfStroke: number;
  closed?: boolean;
};

/**
 * Returns convex stroked segment quads plus 4-vertex SVG miter quads (or
 * 3-vertex bevel fallbacks when `1 / sinHalfAngle > 4`) for a butt-capped
 * SVG polyline or closed polygon.
 */
export function getContourPolylinePolygons(
  options: Readonly<PolylinePolygonsOptions>,
): Array<readonly ContourPoint[]> {
  return getStrokeObstaclePolygons(options);
}
