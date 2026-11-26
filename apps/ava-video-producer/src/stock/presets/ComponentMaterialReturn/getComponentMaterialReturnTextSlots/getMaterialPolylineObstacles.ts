import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { MaterialPoint } from "../ComponentMaterialReturnTextGeometry";

const SVG_MITER_LIMIT = 4;

function _unitVector(
  from: MaterialPoint,
  to: MaterialPoint,
): MaterialPoint | undefined {
  const deltaX = to.x - from.x;
  const deltaY = to.y - from.y;
  const length = Math.hypot(deltaX, deltaY);
  return length > 1e-9 ? { x: deltaX / length, y: deltaY / length } : undefined;
}

function _getOuterCorner(
  vertex: MaterialPoint,
  unitEdge: MaterialPoint,
  unitBisector: MaterialPoint,
  halfStroke: number,
): MaterialPoint {
  const normalX = -unitEdge.y;
  const normalY = unitEdge.x;
  const sign =
    normalX * unitBisector.x + normalY * unitBisector.y >= 0 ? 1 : -1;
  return {
    x: vertex.x + sign * normalX * halfStroke,
    y: vertex.y + sign * normalY * halfStroke,
  };
}

function _createBoxFromPoints(
  points: readonly MaterialPoint[],
): StockObstacleBox {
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

function _getCornerJoinBox(
  previousVertex: MaterialPoint,
  vertex: MaterialPoint,
  nextVertex: MaterialPoint,
  halfStroke: number,
): StockObstacleBox | undefined {
  const unitIn = _unitVector(vertex, previousVertex);
  const unitOut = _unitVector(vertex, nextVertex);
  if (!unitIn || !unitOut) {
    return undefined;
  }
  const bisectorX = -(unitIn.x + unitOut.x);
  const bisectorY = -(unitIn.y + unitOut.y);
  const bisectorLength = Math.hypot(bisectorX, bisectorY);
  const sinHalfAngle =
    Math.hypot(unitIn.x - unitOut.x, unitIn.y - unitOut.y) / 2;
  if (sinHalfAngle <= 1e-9 || bisectorLength <= 1e-9) {
    return undefined;
  }
  const unitBisector = {
    x: bisectorX / bisectorLength,
    y: bisectorY / bisectorLength,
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

/** Returns exact stroked box for one butt-capped segment. */
export function getMaterialSegmentBox(
  start: MaterialPoint,
  end: MaterialPoint,
  halfStroke: number,
): StockObstacleBox {
  const deltaX = end.x - start.x;
  const deltaY = end.y - start.y;
  const length = Math.hypot(deltaX, deltaY);
  if (length <= 1e-9) {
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

/**
 * Returns segment boxes plus 4-vertex SVG miter quads (or 3-vertex bevel
 * fallbacks when `1 / sinHalfAngle > 4`) for a stroked material polyline.
 */
export function getMaterialPolylineObstacles(
  points: readonly MaterialPoint[],
  halfStroke: number,
): StockObstacleBox[] {
  const segments = points.slice(0, -1).map((start, index) => {
    return getMaterialSegmentBox(start, points[index + 1], halfStroke);
  });
  const joins = points.slice(1, -1).flatMap((vertex, index) => {
    const join = _getCornerJoinBox(
      points[index],
      vertex,
      points[index + 2],
      halfStroke,
    );
    return join ? [join] : [];
  });
  return [...segments, ...joins];
}
