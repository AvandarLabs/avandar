import {
  getStrokeObstacleBoxes,
  getStrokeSegmentBox,
} from "../../../primitives/getStrokeObstacleBoxes";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { MaterialPoint } from "../ComponentMaterialReturnTextGeometry";

/** Returns exact stroked box for one butt-capped segment. */
export function getMaterialSegmentBox(
  start: MaterialPoint,
  end: MaterialPoint,
  halfStroke: number,
): StockObstacleBox {
  return getStrokeSegmentBox({
    startPoint: start,
    endPoint: end,
    halfStroke,
    minimumLength: 1e-9,
    padDegenerateSegment: true,
  });
}

/**
 * Returns segment boxes plus 4-vertex SVG miter quads (or 3-vertex bevel
 * fallbacks when `1 / sinHalfAngle > 4`) for a stroked material polyline.
 */
export function getMaterialPolylineObstacles(
  points: readonly MaterialPoint[],
  halfStroke: number,
): StockObstacleBox[] {
  return getStrokeObstacleBoxes({
    points,
    halfStroke,
    minimumLength: 1e-9,
    padDegenerateSegment: true,
  });
}
