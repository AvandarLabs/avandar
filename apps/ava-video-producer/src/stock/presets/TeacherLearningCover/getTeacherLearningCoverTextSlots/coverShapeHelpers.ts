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

/** Returns butt-cap and miter-join obstacle boxes for an open polyline. */
export function getCoverPolylineBoxes(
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

/** Returns round-cap and miter-join boxes for a teaching-hand polyline. */
export function getCoverRoundCapPolylineBoxes(
  points: readonly Point2D[],
  halfStroke: number,
): StockObstacleBox[] {
  const base = getCoverPolylineBoxes(points, halfStroke);
  const caps = [points[0], points[points.length - 1]].map((endpoint) => {
    return {
      xMin: endpoint.x - halfStroke,
      xMax: endpoint.x + halfStroke,
      yMin: endpoint.y - halfStroke,
      yMax: endpoint.y + halfStroke,
    };
  });
  return [...base, ...caps];
}

/** Returns head and body bounds for a standing or seated `PersonGlyph`. */
export function getCoverPersonBoxes(
  centerX: number,
  centerY: number,
  size: number,
  posture: "standing" | "seated",
  personHalf: number,
): StockObstacleBox[] {
  const scale = size / PERSON_BASE_SIZE;
  const strokeHalf = personHalf * scale;
  const maxX = posture === "seated" ? 12 : 10;
  const maxY = posture === "seated" ? 24 : 25;
  return [
    {
      xMin: centerX - 7 * scale - strokeHalf,
      xMax: centerX + 7 * scale + strokeHalf,
      yMin: centerY - 21 * scale - strokeHalf,
      yMax: centerY - 7 * scale + strokeHalf,
    },
    {
      xMin: centerX - 10 * scale - strokeHalf,
      xMax: centerX + maxX * scale + strokeHalf,
      yMin: centerY - 4 * scale - strokeHalf,
      yMax: centerY + maxY * scale + strokeHalf,
    },
  ];
}
