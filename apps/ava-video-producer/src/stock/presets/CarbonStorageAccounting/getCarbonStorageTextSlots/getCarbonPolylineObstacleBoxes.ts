import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { CarbonPoint } from "../CarbonStorageAccountingTextGeometry";

const SVG_MITER_LIMIT = 4;

function _getUnitDirection(
  origin: CarbonPoint,
  target: CarbonPoint,
): CarbonPoint | undefined {
  const length = Math.hypot(target.x - origin.x, target.y - origin.y);
  return length > 1e-9
    ? { x: (target.x - origin.x) / length, y: (target.y - origin.y) / length }
    : undefined;
}

function _getOuterCorner(
  vertex: CarbonPoint,
  unitEdge: CarbonPoint,
  unitBisector: CarbonPoint,
  halfStroke: number,
): CarbonPoint {
  const normalX = -unitEdge.y;
  const normalY = unitEdge.x;
  const sign =
    normalX * unitBisector.x + normalY * unitBisector.y >= 0 ? 1 : -1;
  return {
    x: vertex.x + sign * normalX * halfStroke,
    y: vertex.y + sign * normalY * halfStroke,
  };
}

function _getBoxFromPoints(points: readonly CarbonPoint[]): StockObstacleBox {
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

function _getButtSegmentBox(
  start: CarbonPoint,
  end: CarbonPoint,
  halfStroke: number,
): StockObstacleBox {
  const length = Math.hypot(end.x - start.x, end.y - start.y);
  if (length <= 1e-9) {
    return { xMin: start.x, xMax: start.x, yMin: start.y, yMax: start.y };
  }
  const offsetX = (Math.abs(end.y - start.y) / length) * halfStroke;
  const offsetY = (Math.abs(end.x - start.x) / length) * halfStroke;
  return {
    xMin: Math.min(start.x, end.x) - offsetX,
    xMax: Math.max(start.x, end.x) + offsetX,
    yMin: Math.min(start.y, end.y) - offsetY,
    yMax: Math.max(start.y, end.y) + offsetY,
  };
}

function _getMiterCornerBox(
  previous: CarbonPoint,
  vertex: CarbonPoint,
  next: CarbonPoint,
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
  const p1 = _getOuterCorner(vertex, unitIn, unitBisector, halfStroke);
  const p2 = _getOuterCorner(vertex, unitOut, unitBisector, halfStroke);
  if (1 / sinHalfAngle > SVG_MITER_LIMIT) {
    return _getBoxFromPoints([vertex, p1, p2]);
  }
  const miterDistance = halfStroke / sinHalfAngle;
  return _getBoxFromPoints([
    vertex,
    p1,
    {
      x: vertex.x + unitBisector.x * miterDistance,
      y: vertex.y + unitBisector.y * miterDistance,
    },
    p2,
  ]);
}

/** Returns butt-cap and SVG miter/bevel obstacle boxes for an open polyline. */
export function getCarbonPolylineObstacleBoxes(
  points: readonly CarbonPoint[],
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
