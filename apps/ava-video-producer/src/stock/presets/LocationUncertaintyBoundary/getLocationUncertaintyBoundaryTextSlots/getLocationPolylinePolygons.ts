import { getStrokeObstaclePolygons } from "../../../primitives/getStrokeObstacleBoxes";
import type { LocationPoint } from "../LocationUncertaintyBoundaryTextGeometry";

type PolylinePolygonsOptions = {
  points: readonly LocationPoint[];
  halfStroke: number;
  closed?: boolean;
};

/**
 * Returns convex stroked segment quads plus 4-vertex SVG miter quads (or
 * 3-vertex bevel fallbacks when `1 / sinHalfAngle > 4`) for a butt-capped
 * SVG polyline or closed polygon.
 */
export function getLocationPolylinePolygons(
  options: Readonly<PolylinePolygonsOptions>,
): Array<readonly LocationPoint[]> {
  return getStrokeObstaclePolygons(options);
}

/** Returns butt-capped stroke quads for one location accounting bracket. */
export function getLocationBracketPolygons(
  bracketX: number,
  bracketY: number,
  halfStroke: number,
): Array<readonly LocationPoint[]> {
  return getLocationPolylinePolygons({
    points: [
      { x: bracketX, y: bracketY },
      { x: bracketX + 12, y: bracketY },
      { x: bracketX + 12, y: bracketY + 20 },
      { x: bracketX, y: bracketY + 20 },
    ],
    halfStroke,
  });
}
