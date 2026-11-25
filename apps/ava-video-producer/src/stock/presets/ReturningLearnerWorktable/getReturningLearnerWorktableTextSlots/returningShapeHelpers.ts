import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";

type Point2D = Readonly<{ x: number; y: number }>;

const SVG_MITER_LIMIT = 4;
const PERSON_BASE_SIZE = 48;

function _getButtSegmentBox(
  start: Point2D,
  end: Point2D,
  halfStroke: number,
): StockObstacleBox {
  const deltaX = end.x - start.x;
  const deltaY = end.y - start.y;
  const length = Math.hypot(deltaX, deltaY);
  if (length <= 0) {
    return { xMin: start.x, xMax: start.x, yMin: start.y, yMax: start.y };
  }
  const offsetX = (Math.abs(deltaY) / length) * halfStroke;
  const offsetY = (Math.abs(deltaX) / length) * halfStroke;
  return {
    xMin: Math.min(start.x, end.x) - offsetX,
    xMax: Math.max(start.x, end.x) + offsetX,
    yMin: Math.min(start.y, end.y) - offsetY,
    yMax: Math.max(start.y, end.y) + offsetY,
  };
}

function _getMiterCornerBox(
  previous: Point2D,
  vertex: Point2D,
  next: Point2D,
  halfStroke: number,
): StockObstacleBox | undefined {
  const inX = previous.x - vertex.x;
  const inY = previous.y - vertex.y;
  const outX = next.x - vertex.x;
  const outY = next.y - vertex.y;
  const inLength = Math.hypot(inX, inY);
  const outLength = Math.hypot(outX, outY);
  if (inLength <= 0 || outLength <= 0) {
    return undefined;
  }
  const unitInX = inX / inLength;
  const unitInY = inY / inLength;
  const unitOutX = outX / outLength;
  const unitOutY = outY / outLength;
  const bisectorX = -(unitInX + unitOutX);
  const bisectorY = -(unitInY + unitOutY);
  const bisectorLength = Math.hypot(bisectorX, bisectorY);
  const sinHalfAngle = Math.hypot(unitInX - unitOutX, unitInY - unitOutY) / 2;
  if (
    bisectorLength <= 0 ||
    sinHalfAngle <= 0 ||
    1 / sinHalfAngle > SVG_MITER_LIMIT
  ) {
    return undefined;
  }
  const miterDistance = halfStroke / sinHalfAngle;
  const tipX = vertex.x + (bisectorX / bisectorLength) * miterDistance;
  const tipY = vertex.y + (bisectorY / bisectorLength) * miterDistance;
  return {
    xMin: Math.min(vertex.x, tipX),
    xMax: Math.max(vertex.x, tipX),
    yMin: Math.min(vertex.y, tipY),
    yMax: Math.max(vertex.y, tipY),
  };
}

function _getQuadExtrema(
  first: number,
  control: number,
  end: number,
): number[] {
  const denominator = first - 2 * control + end;
  if (Math.abs(denominator) <= 1e-9) {
    return [first, end];
  }
  const ratio = (first - control) / denominator;
  if (ratio <= 0 || ratio >= 1) {
    return [first, end];
  }
  const rest = 1 - ratio;
  const value =
    rest * rest * first + 2 * rest * ratio * control + ratio * ratio * end;
  return [first, end, value];
}

/** Returns butt-cap and miter-join obstacle boxes for an open polyline. */
export function getPolylineObstacleBoxes(
  points: readonly Point2D[],
  halfStroke: number,
): StockObstacleBox[] {
  const segments = points.slice(0, -1).map((point, index) => {
    return _getButtSegmentBox(point, points[index + 1], halfStroke);
  });
  const miters = points.slice(1, -1).flatMap((vertex, index) => {
    const corner = _getMiterCornerBox(
      points[index],
      vertex,
      points[index + 2],
      halfStroke,
    );
    return corner ? [corner] : [];
  });
  return [...segments, ...miters];
}

/** Returns analytical stroke-expanded bounds for one quadratic Bezier curve. */
export function getQuadBezierObstacleBox(
  start: Point2D,
  control: Point2D,
  end: Point2D,
  halfStroke: number,
): StockObstacleBox {
  const xs = _getQuadExtrema(start.x, control.x, end.x);
  const ys = _getQuadExtrema(start.y, control.y, end.y);
  return {
    xMin: Math.min(...xs) - halfStroke,
    xMax: Math.max(...xs) + halfStroke,
    yMin: Math.min(...ys) - halfStroke,
    yMax: Math.max(...ys) + halfStroke,
  };
}

/** Returns exact head and body bounds for a standing `PersonGlyph`. */
export function getStandingPersonObstacleBoxes(
  centerX: number,
  centerY: number,
  size: number,
  personHalf: number,
): StockObstacleBox[] {
  const scale = size / PERSON_BASE_SIZE;
  const strokeHalf = personHalf * scale;
  return [
    {
      xMin: centerX - 7 * scale - strokeHalf,
      xMax: centerX + 7 * scale + strokeHalf,
      yMin: centerY - 21 * scale - strokeHalf,
      yMax: centerY - 7 * scale + strokeHalf,
    },
    {
      xMin: centerX - 10 * scale - strokeHalf,
      xMax: centerX + 10 * scale + strokeHalf,
      yMin: centerY - 4 * scale - strokeHalf,
      yMax: centerY + 25 * scale + strokeHalf,
    },
  ];
}
