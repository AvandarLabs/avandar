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

function _getCornerPoints(
  previous: Point2D,
  vertex: Point2D,
  next: Point2D,
  halfStroke: number,
): Point2D[] {
  const unitIn = _unitVector(vertex, previous);
  const unitOut = _unitVector(vertex, next);
  if (!unitIn || !unitOut) {
    return [vertex];
  }
  const normalInLeft = { x: -unitIn.y, y: unitIn.x };
  const normalOutLeft = { x: -unitOut.y, y: unitOut.x };
  const bevelPoints: Point2D[] = [
    {
      x: vertex.x + normalInLeft.x * halfStroke,
      y: vertex.y + normalInLeft.y * halfStroke,
    },
    {
      x: vertex.x - normalInLeft.x * halfStroke,
      y: vertex.y - normalInLeft.y * halfStroke,
    },
    {
      x: vertex.x + normalOutLeft.x * halfStroke,
      y: vertex.y + normalOutLeft.y * halfStroke,
    },
    {
      x: vertex.x - normalOutLeft.x * halfStroke,
      y: vertex.y - normalOutLeft.y * halfStroke,
    },
  ];
  const sinHalfAngle =
    Math.hypot(unitIn.x - unitOut.x, unitIn.y - unitOut.y) / 2;
  const bisectorLength = Math.hypot(unitIn.x + unitOut.x, unitIn.y + unitOut.y);
  if (
    sinHalfAngle <= 1e-9 ||
    1 / sinHalfAngle > SVG_MITER_LIMIT ||
    bisectorLength <= 1e-9
  ) {
    return bevelPoints;
  }
  const miterLength = halfStroke / sinHalfAngle;
  const bisectorX = (unitIn.x + unitOut.x) / bisectorLength;
  const bisectorY = (unitIn.y + unitOut.y) / bisectorLength;
  return [
    ...bevelPoints,
    {
      x: vertex.x - bisectorX * miterLength,
      y: vertex.y - bisectorY * miterLength,
    },
  ];
}

function _getCapPoints(
  endpoint: Point2D,
  adjacent: Point2D,
  halfStroke: number,
  lineCap: "butt" | "round",
): Point2D[] {
  if (lineCap === "round") {
    return [
      { x: endpoint.x - halfStroke, y: endpoint.y - halfStroke },
      { x: endpoint.x + halfStroke, y: endpoint.y + halfStroke },
    ];
  }
  const direction = _unitVector(endpoint, adjacent);
  if (!direction) {
    return [endpoint];
  }
  const normalX = -direction.y * halfStroke;
  const normalY = direction.x * halfStroke;
  return [
    { x: endpoint.x + normalX, y: endpoint.y + normalY },
    { x: endpoint.x - normalX, y: endpoint.y - normalY },
  ];
}

function _boxFromPoints(points: readonly Point2D[]): StockObstacleBox {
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

/**
 * Computes exact SVG stroked polyline bounds with butt or round caps and
 * miter-limit-4 corner joins for `chosen-service-access` obstacle checks.
 */
export function getServiceAccessPolylineBounds(
  options: Readonly<PolylineBoundsOptions>,
): StockObstacleBox {
  const { points, strokeWidth, lineCap = "butt", closed = false } = options;
  const halfStroke = strokeWidth / 2;
  const envelopePoints = points.flatMap((point, index) => {
    if (closed) {
      const previous = points[(index - 1 + points.length) % points.length];
      const next = points[(index + 1) % points.length];
      return _getCornerPoints(previous, point, next, halfStroke);
    }
    if (index === 0) {
      return _getCapPoints(point, points[1], halfStroke, lineCap);
    }
    if (index === points.length - 1) {
      return _getCapPoints(
        point,
        points[points.length - 2],
        halfStroke,
        lineCap,
      );
    }
    return _getCornerPoints(
      points[index - 1],
      point,
      points[index + 1],
      halfStroke,
    );
  });
  return _boxFromPoints(envelopePoints);
}
