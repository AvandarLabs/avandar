import {
  getStrokeObstacleBoxes,
  type StrokePoint,
} from "../../../primitives/getStrokeObstacleBoxes";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";

/**
 * Returns segment boxes plus 4-vertex SVG miter quads (or 3-vertex bevel
 * fallbacks when `1 / sinHalfAngle > 4`) for a butt-capped stroked polyline.
 */
export function getCoordinationPolylineObstacles(
  points: readonly StrokePoint[],
  halfStroke: number,
): StockObstacleBox[] {
  return getStrokeObstacleBoxes({
    points,
    halfStroke,
    minimumLength: 1e-9,
    padDegenerateSegment: true,
  });
}
