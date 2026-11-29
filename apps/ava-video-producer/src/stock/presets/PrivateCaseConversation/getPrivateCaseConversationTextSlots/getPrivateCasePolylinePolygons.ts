import { getStrokeObstaclePolygons } from "../../../primitives/getStrokeObstacleBoxes";
import type { PrivateCasePoint } from "../PrivateCaseConversationTextGeometry";

type PolylinePolygonsOptions = {
  points: readonly PrivateCasePoint[];
  halfStroke: number;
  closed?: boolean;
};

/**
 * Returns convex stroked segment quads plus 4-vertex SVG miter quads (or
 * 3-vertex bevel fallbacks when `1 / sinHalfAngle > 4`) for a polyline.
 */
export function getPrivateCasePolylinePolygons(
  options: Readonly<PolylinePolygonsOptions>,
): Array<readonly PrivateCasePoint[]> {
  return getStrokeObstaclePolygons(options);
}
