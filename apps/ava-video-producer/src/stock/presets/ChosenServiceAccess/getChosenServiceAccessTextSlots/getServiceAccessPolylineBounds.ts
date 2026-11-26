import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";

type Point2D = Readonly<{ x: number; y: number }>;

type PolylineBoundsOptions = {
  points: readonly Point2D[];
  strokeWidth: number;
  lineCap?: "butt" | "round";
  closed?: boolean;
};

const SVG_MITER_LIMIT = 4;

function _unitVector(from: Point2D, to: Point2D): Point2D | undefined {
  const deltaX = to.x - from.x;
  const deltaY = to.y - from.y;
  const length = Math.hypot(deltaX, deltaY);
  return length > 1e-9 ? { x: deltaX / length, y: deltaY / length } : undefined;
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

function _createBoxFromPoints(points: readonly Point2D[]): StockObstacleBox {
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

function _getSegmentBox(
  start: Point2D,
  end: Point2D,
  halfStroke: number,
  lineCap: "butt" | "round",
): StockObstacleBox {
  const length = Math.hypot(end.x - start.x, end.y - start.y);
  if (length <= 1e-9) {
    return {
      xMin: start.x - halfStroke,
      xMax: start.x + halfStroke,
      yMin: start.y - halfStroke,
      yMax: start.y + halfStroke,
    };
  }
  const offsetX =
    lineCap === "round"
      ? halfStroke
      : (Math.abs(end.y - start.y) / length) * halfStroke;
  const offsetY =
    lineCap === "round"
      ? halfStroke
      : (Math.abs(end.x - start.x) / length) * halfStroke;
  return {
    xMin: Math.min(start.x, end.x) - offsetX,
    xMax: Math.max(start.x, end.x) + offsetX,
    yMin: Math.min(start.y, end.y) - offsetY,
    yMax: Math.max(start.y, end.y) + offsetY,
  };
}

function _getCornerBox(
  previousVertex: Point2D,
  vertex: Point2D,
  nextVertex: Point2D,
  halfStroke: number,
): StockObstacleBox | undefined {
  const unitIn = _unitVector(vertex, previousVertex);
  const unitOut = _unitVector(vertex, nextVertex);
  if (!unitIn || !unitOut) {
    return undefined;
  }
  const bisectorX = -(unitIn.x + unitOut.x);
  const bisectorY = -(unitIn.y + unitOut.y);
  const bisectorLen = Math.hypot(bisectorX, bisectorY);
  const sinHalfAngle =
    Math.hypot(unitIn.x - unitOut.x, unitIn.y - unitOut.y) / 2;
  if (bisectorLen <= 1e-9 || sinHalfAngle <= 1e-9) {
    return undefined;
  }
  const unitBisector = {
    x: bisectorX / bisectorLen,
    y: bisectorY / bisectorLen,
  };
  const firstCorner = _getOuterCorner(vertex, unitIn, unitBisector, halfStroke);
  const secondCorner = _getOuterCorner(
    vertex,
    unitOut,
    unitBisector,
    halfStroke,
  );
  if (1 / sinHalfAngle > SVG_MITER_LIMIT) {
    return _createBoxFromPoints([vertex, firstCorner, secondCorner]);
  }
  const miterDistance = halfStroke / sinHalfAngle;
  return _createBoxFromPoints([
    vertex,
    firstCorner,
    {
      x: vertex.x + unitBisector.x * miterDistance,
      y: vertex.y + unitBisector.y * miterDistance,
    },
    secondCorner,
  ]);
}

/**
 * Returns exact per-segment boxes plus 4-vertex SVG miter quads (or 3-vertex
 * bevel fallbacks when `1 / sinHalfAngle > 4`) for a stroked polyline.
 */
export function getServiceAccessPolylineBounds(
  options: Readonly<PolylineBoundsOptions>,
): StockObstacleBox[] {
  const { points, strokeWidth, lineCap = "butt", closed = false } = options;
  const halfStroke = strokeWidth / 2;
  const segmentCount = closed ? points.length : points.length - 1;
  const segmentBoxes = Array.from(
    { length: segmentCount },
    (_unused, index) => {
      const start = points[index];
      const end = points[(index + 1) % points.length];
      return _getSegmentBox(start, end, halfStroke, lineCap);
    },
  );
  const cornerBoxes = points.flatMap((vertex, index) => {
    if (!closed && (index === 0 || index === points.length - 1)) {
      return [];
    }
    const previousVertex = points[(index - 1 + points.length) % points.length];
    const nextVertex = points[(index + 1) % points.length];
    const corner = _getCornerBox(
      previousVertex,
      vertex,
      nextVertex,
      halfStroke,
    );
    return corner ? [corner] : [];
  });
  return [...segmentBoxes, ...cornerBoxes];
}
