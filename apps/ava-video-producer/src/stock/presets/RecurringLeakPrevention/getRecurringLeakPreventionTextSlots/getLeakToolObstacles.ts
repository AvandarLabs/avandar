import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";

type Point2D = {
  x: number;
  y: number;
};

type LeakSegmentBoxOptions = {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  halfStroke: number;
};

type ToolVertices = {
  pivotPoint: Point2D;
  elbowPoint: Point2D;
  tipPoint: Point2D;
};

function _rotateAroundJoint(
  offsetX: number,
  offsetY: number,
  angleRadians: number,
): Point2D {
  const cosine = Math.cos(angleRadians);
  const sine = Math.sin(angleRadians);
  return {
    x: 480 + offsetX * cosine - offsetY * sine,
    y: 260 + offsetX * sine + offsetY * cosine,
  };
}

function _getSegmentNormal(
  startPoint: Readonly<Point2D>,
  endPoint: Readonly<Point2D>,
  halfStroke: number,
): Point2D {
  const deltaX = endPoint.x - startPoint.x;
  const deltaY = endPoint.y - startPoint.y;
  const length = Math.hypot(deltaX, deltaY);
  return {
    x: (-deltaY / length) * halfStroke,
    y: (deltaX / length) * halfStroke,
  };
}

function _getElbowMiterPoint(
  vertices: Readonly<ToolVertices>,
  halfStroke: number,
): Point2D {
  const { pivotPoint, elbowPoint, tipPoint } = vertices;
  const firstLength = Math.hypot(
    pivotPoint.x - elbowPoint.x,
    pivotPoint.y - elbowPoint.y,
  );
  const secondLength = Math.hypot(
    tipPoint.x - elbowPoint.x,
    tipPoint.y - elbowPoint.y,
  );
  const backUnitX = (pivotPoint.x - elbowPoint.x) / firstLength;
  const backUnitY = (pivotPoint.y - elbowPoint.y) / firstLength;
  const forwardUnitX = (tipPoint.x - elbowPoint.x) / secondLength;
  const forwardUnitY = (tipPoint.y - elbowPoint.y) / secondLength;
  const bisectorX = -(backUnitX + forwardUnitX);
  const bisectorY = -(backUnitY + forwardUnitY);
  const bisectorLength = Math.hypot(bisectorX, bisectorY);
  const dotProduct = backUnitX * forwardUnitX + backUnitY * forwardUnitY;
  const miterLength = halfStroke / Math.sqrt((1 - dotProduct) / 2);
  return {
    x: elbowPoint.x + (bisectorX / bisectorLength) * miterLength,
    y: elbowPoint.y + (bisectorY / bisectorLength) * miterLength,
  };
}

/** Returns exact axis-aligned bounds for a butt-capped SVG line segment. */
export function getStrokedSegmentBox(
  options: Readonly<LeakSegmentBoxOptions>,
): StockObstacleBox {
  const { startX, startY, endX, endY, halfStroke } = options;
  const deltaX = endX - startX;
  const deltaY = endY - startY;
  const length = Math.hypot(deltaX, deltaY);
  const normalX =
    length > 0 ? Math.abs(deltaY / length) * halfStroke : halfStroke;
  const normalY =
    length > 0 ? Math.abs(deltaX / length) * halfStroke : halfStroke;
  return {
    xMin: Math.min(startX, endX) - normalX,
    xMax: Math.max(startX, endX) + normalX,
    yMin: Math.min(startY, endY) - normalY,
    yMax: Math.max(startY, endY) + normalY,
  };
}

function _getSegmentCorners(
  startPoint: Readonly<Point2D>,
  endPoint: Readonly<Point2D>,
  halfStroke: number,
): Point2D[] {
  const normal = _getSegmentNormal(startPoint, endPoint, halfStroke);
  return [
    { x: startPoint.x + normal.x, y: startPoint.y + normal.y },
    { x: startPoint.x - normal.x, y: startPoint.y - normal.y },
    { x: endPoint.x + normal.x, y: endPoint.y + normal.y },
    { x: endPoint.x - normal.x, y: endPoint.y - normal.y },
  ];
}

function _getPointsBoundingBox(points: readonly Point2D[]): StockObstacleBox {
  const xs = points.map((point) => {
    return point.x;
  });
  const ys = points.map((point) => {
    return point.y;
  });
  return {
    xMin: Math.min(...xs),
    xMax: Math.max(...xs),
    yMin: Math.min(...ys),
    yMax: Math.max(...ys),
  };
}

/** Returns exact rotated SVG stroke and miter bounds for TighteningTool. */
export function getTighteningToolBox(
  interventionProgress: number,
  halfStroke: number,
): StockObstacleBox {
  const angleRadians = ((-35 + 70 * interventionProgress) * Math.PI) / 180;
  const vertices: ToolVertices = {
    pivotPoint: _rotateAroundJoint(0, 0, angleRadians),
    elbowPoint: _rotateAroundJoint(-22, 30, angleRadians),
    tipPoint: _rotateAroundJoint(-30, 22, angleRadians),
  };
  return _getPointsBoundingBox([
    ..._getSegmentCorners(vertices.pivotPoint, vertices.elbowPoint, halfStroke),
    ..._getSegmentCorners(vertices.elbowPoint, vertices.tipPoint, halfStroke),
    _getElbowMiterPoint(vertices, halfStroke),
  ]);
}
