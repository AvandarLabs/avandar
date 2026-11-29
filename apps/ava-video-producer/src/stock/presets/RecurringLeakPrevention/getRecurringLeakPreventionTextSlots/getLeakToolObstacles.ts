import {
  getStrokeObstaclePolygons,
  getStrokeSegmentBox,
  type StrokePoint,
} from "../../../primitives/getStrokeObstacleBoxes";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";

type LeakSegmentBoxOptions = {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  halfStroke: number;
};

function _rotateAroundJoint(
  offsetX: number,
  offsetY: number,
  angleRadians: number,
): StrokePoint {
  const cosine = Math.cos(angleRadians);
  const sine = Math.sin(angleRadians);
  return {
    x: 480 + offsetX * cosine - offsetY * sine,
    y: 260 + offsetX * sine + offsetY * cosine,
  };
}

function _getPointsBoundingBox(
  points: readonly StrokePoint[],
): StockObstacleBox {
  const xCoordinates = points.map((point) => {
    return point.x;
  });
  const yCoordinates = points.map((point) => {
    return point.y;
  });
  return {
    xMin: Math.min(...xCoordinates),
    xMax: Math.max(...xCoordinates),
    yMin: Math.min(...yCoordinates),
    yMax: Math.max(...yCoordinates),
  };
}

/** Returns exact axis-aligned bounds for a butt-capped SVG line segment. */
export function getStrokedSegmentBox(
  options: Readonly<LeakSegmentBoxOptions>,
): StockObstacleBox {
  const { startX, startY, endX, endY, halfStroke } = options;
  return getStrokeSegmentBox({
    startPoint: { x: startX, y: startY },
    endPoint: { x: endX, y: endY },
    halfStroke,
    minimumLength: 0,
    padDegenerateSegment: true,
  });
}

/** Returns exact rotated SVG stroke and miter bounds for TighteningTool. */
export function getTighteningToolBox(
  interventionProgress: number,
  halfStroke: number,
): StockObstacleBox {
  const angleRadians = ((-35 + 70 * interventionProgress) * Math.PI) / 180;
  const polygons = getStrokeObstaclePolygons({
    points: [
      _rotateAroundJoint(0, 0, angleRadians),
      _rotateAroundJoint(-22, 30, angleRadians),
      _rotateAroundJoint(-30, 22, angleRadians),
    ],
    halfStroke,
    minimumLength: 0,
    minimumBisectorLength: 0,
    minimumSinHalfAngle: 0,
  });
  return _getPointsBoundingBox(polygons.flat());
}
