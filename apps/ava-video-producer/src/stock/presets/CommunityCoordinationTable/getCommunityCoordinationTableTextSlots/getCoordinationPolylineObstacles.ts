import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";

type Point2D = Readonly<{ x: number; y: number }>;

type MiterVertexOptions = {
  previous: Point2D;
  vertex: Point2D;
  next: Point2D;
  halfStroke: number;
};

const MITER_LIMIT = 4;

function _getSegmentBox(
  start: Point2D,
  end: Point2D,
  halfStroke: number,
): StockObstacleBox {
  const deltaX = end.x - start.x;
  const deltaY = end.y - start.y;
  const length = Math.hypot(deltaX, deltaY);
  if (length === 0) {
    return {
      xMin: start.x - halfStroke,
      xMax: start.x + halfStroke,
      yMin: start.y - halfStroke,
      yMax: start.y + halfStroke,
    };
  }
  const normalX = Math.abs((-deltaY / length) * halfStroke);
  const normalY = Math.abs((deltaX / length) * halfStroke);
  return {
    xMin: Math.min(start.x, end.x) - normalX,
    xMax: Math.max(start.x, end.x) + normalX,
    yMin: Math.min(start.y, end.y) - normalY,
    yMax: Math.max(start.y, end.y) + normalY,
  };
}

function _getMiterJoinBox({
  previous,
  vertex,
  next,
  halfStroke,
}: Readonly<MiterVertexOptions>): StockObstacleBox | undefined {
  const inLen = Math.hypot(previous.x - vertex.x, previous.y - vertex.y);
  const outLen = Math.hypot(next.x - vertex.x, next.y - vertex.y);
  if (inLen === 0 || outLen === 0) {
    return undefined;
  }
  const unitInX = (previous.x - vertex.x) / inLen;
  const unitInY = (previous.y - vertex.y) / inLen;
  const unitOutX = (next.x - vertex.x) / outLen;
  const unitOutY = (next.y - vertex.y) / outLen;
  const sinHalfAngle = Math.hypot(unitInX - unitOutX, unitInY - unitOutY) / 2;
  const bisectorX = -(unitInX + unitOutX);
  const bisectorY = -(unitInY + unitOutY);
  const bisectorLen = Math.hypot(bisectorX, bisectorY);
  if (
    sinHalfAngle <= 0 ||
    bisectorLen <= 1e-9 ||
    1 / sinHalfAngle > MITER_LIMIT
  ) {
    return undefined;
  }
  const miterLength = halfStroke / sinHalfAngle;
  const tipX = vertex.x + (bisectorX / bisectorLen) * miterLength;
  const tipY = vertex.y + (bisectorY / bisectorLen) * miterLength;
  return {
    xMin: Math.min(vertex.x, tipX),
    xMax: Math.max(vertex.x, tipX),
    yMin: Math.min(vertex.y, tipY),
    yMax: Math.max(vertex.y, tipY),
  };
}

/**
 * Returns segment and exact SVG miter-join boxes for a butt-capped stroked
 * polyline using `strokeMiterlimit="4"`.
 */
export function getCoordinationPolylineObstacles(
  points: readonly Point2D[],
  halfStroke: number,
): StockObstacleBox[] {
  const segments = points.slice(0, -1).map((start, index) => {
    return _getSegmentBox(start, points[index + 1], halfStroke);
  });
  const miters = points.slice(1, -1).flatMap((vertex, index) => {
    const join = _getMiterJoinBox({
      previous: points[index],
      vertex,
      next: points[index + 2],
      halfStroke,
    });
    return join ? [join] : [];
  });
  return [...segments, ...miters];
}
