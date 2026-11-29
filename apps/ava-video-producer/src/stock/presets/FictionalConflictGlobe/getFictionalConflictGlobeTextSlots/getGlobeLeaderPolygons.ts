import { getStrokeObstaclePolygons } from "../../../primitives/getStrokeObstacleBoxes";
import type { GlobePoint } from "../FictionalConflictGlobeTextGeometry";

function _parseLeaderPoints(pathData: string): GlobePoint[] {
  const vertices = [...pathData.matchAll(/[ML]([\d.e+-]+) ([\d.e+-]+)/g)].map(
    (match) => {
      return { x: Number(match[1]), y: Number(match[2]) };
    },
  );
  const horizontalMatch = pathData.match(/H([\d.e+-]+)/);
  return horizontalMatch && vertices.length > 0
    ? [
        ...vertices,
        {
          x: Number(horizontalMatch[1]),
          y: vertices[vertices.length - 1].y,
        },
      ]
    : vertices;
}

/**
 * Parses a bent leader path into convex stroked segment quads plus 4-vertex
 * SVG miter quads (or 3-vertex bevel fallbacks when `1 / sinHalfAngle > 4`).
 */
export function getGlobeLeaderPolygons(
  pathData: string,
  halfStroke: number,
): Array<readonly GlobePoint[]> {
  return getStrokeObstaclePolygons({
    points: _parseLeaderPoints(pathData),
    halfStroke,
  });
}
