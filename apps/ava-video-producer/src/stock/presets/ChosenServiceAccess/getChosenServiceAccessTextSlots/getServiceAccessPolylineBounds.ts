import {
  getStrokeObstacleBoxes,
  type StrokeLineCap,
  type StrokePoint,
} from "../../../primitives/getStrokeObstacleBoxes";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";

type PolylineBoundsOptions = {
  points: readonly StrokePoint[];
  strokeWidth: number;
  lineCap?: StrokeLineCap;
  closed?: boolean;
};

/**
 * Returns exact per-segment boxes plus 4-vertex SVG miter quads (or 3-vertex
 * bevel fallbacks when `1 / sinHalfAngle > 4`) for a stroked polyline.
 */
export function getServiceAccessPolylineBounds(
  options: Readonly<PolylineBoundsOptions>,
): StockObstacleBox[] {
  const { points, strokeWidth, lineCap = "butt", closed = false } = options;
  return getStrokeObstacleBoxes({
    points,
    halfStroke: strokeWidth / 2,
    lineCap,
    closed,
    minimumLength: 1e-9,
    padDegenerateSegment: true,
  });
}
