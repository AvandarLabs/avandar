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

function _getOuterCorner(
  vertex: Point2D,
  unitEdge: Point2D,
  unitBisector: Point2D,
  halfStroke: number,
): Point2D {
  const normalX = -unitEdge.y;
  const normalY = unitEdge.x;
  const sign =
    normalX * unitBisector.x + normalY * unitBisector.y >= 0 ? 1 : -1;
  return {
    x: vertex.x + sign * normalX * halfStroke,
    y: vertex.y + sign * normalY * halfStroke,
  };
}

function _getBoxFromPoints(points: readonly Point2D[]): StockObstacleBox {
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

function _getUnitDirection(
  origin: Point2D,
  target: Point2D,
): Point2D | undefined {
  const length = Math.hypot(target.x - origin.x, target.y - origin.y);
  return length > 1e-9
    ? { x: (target.x - origin.x) / length, y: (target.y - origin.y) / length }
    : undefined;
}

function _getMiterCornerBox(
  previous: Point2D,
  vertex: Point2D,
  next: Point2D,
  halfStroke: number,
): StockObstacleBox | undefined {
  const unitIn = _getUnitDirection(vertex, previous);
  const unitOut = _getUnitDirection(vertex, next);
  if (!unitIn || !unitOut) {
    return undefined;
  }
  const bisectorLength = Math.hypot(
    -(unitIn.x + unitOut.x),
    -(unitIn.y + unitOut.y),
  );
  const sinHalfAngle =
    Math.hypot(unitIn.x - unitOut.x, unitIn.y - unitOut.y) / 2;
  if (bisectorLength <= 1e-9 || sinHalfAngle <= 1e-9) {
    return undefined;
  }
  const unitBisector = {
    x: -(unitIn.x + unitOut.x) / bisectorLength,
    y: -(unitIn.y + unitOut.y) / bisectorLength,
  };
  const firstCorner = _getOuterCorner(vertex, unitIn, unitBisector, halfStroke);
  const secondCorner = _getOuterCorner(
    vertex,
    unitOut,
    unitBisector,
    halfStroke,
  );
  if (1 / sinHalfAngle > SVG_MITER_LIMIT) {
    return _getBoxFromPoints([vertex, firstCorner, secondCorner]);
  }
  const miterDistance = halfStroke / sinHalfAngle;
  return _getBoxFromPoints([
    vertex,
    firstCorner,
    {
      x: vertex.x + unitBisector.x * miterDistance,
      y: vertex.y + unitBisector.y * miterDistance,
    },
    secondCorner,
  ]);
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

/** Returns butt-cap and miter/bevel obstacle boxes for an open polyline. */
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

/** Returns segment and miter/bevel-join obstacle boxes for a closed polygon. */
export function getClosedPolygonObstacleBoxes(
  points: readonly Point2D[],
  halfStroke: number,
): StockObstacleBox[] {
  const count = points.length;
  const segments = points.map((point, index) => {
    return _getButtSegmentBox(point, points[(index + 1) % count], halfStroke);
  });
  const miters = points.flatMap((vertex, index) => {
    const corner = _getMiterCornerBox(
      points[(index + count - 1) % count],
      vertex,
      points[(index + 1) % count],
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
