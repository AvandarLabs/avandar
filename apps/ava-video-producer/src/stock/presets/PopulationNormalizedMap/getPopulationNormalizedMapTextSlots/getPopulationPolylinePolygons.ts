import { getStrokeObstaclePolygons } from "../../../primitives/getStrokeObstacleBoxes";
import type { PopulationPoint } from "../PopulationNormalizedMapTextGeometry";

type PolylinePolygonsOptions = {
  points: readonly PopulationPoint[];
  halfStroke: number;
  closed?: boolean;
};

/**
 * Returns convex stroked segment quads plus 4-vertex SVG miter quads (or
 * 3-vertex bevel fallbacks when `1 / sinHalfAngle > 4`) for a polyline.
 */
export function getPopulationPolylinePolygons(
  options: Readonly<PolylinePolygonsOptions>,
): Array<readonly PopulationPoint[]> {
  return getStrokeObstaclePolygons(options);
}
