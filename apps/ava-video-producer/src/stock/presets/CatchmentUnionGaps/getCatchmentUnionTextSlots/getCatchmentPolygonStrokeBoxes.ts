import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";

type Point2D = readonly [number, number];

const MITER_LIMIT = 4;
const EDGE_FILTER_DILATE = 2;

function _getUnitDirection(
  origin: Point2D,
  target: Point2D,
): Point2D | undefined {
  const deltaX = target[0] - origin[0];
  const deltaY = target[1] - origin[1];
  const length = Math.hypot(deltaX, deltaY);
  return length > 1e-9 ? [deltaX / length, deltaY / length] : undefined;
}

function _getOuterCorner(
  vertex: Point2D,
  unitEdge: Point2D,
  unitBisector: Point2D,
  halfStroke: number,
): Point2D {
  const normalX = -unitEdge[1];
  const normalY = unitEdge[0];
  const sign =
    normalX * unitBisector[0] + normalY * unitBisector[1] >= 0 ? 1 : -1;
  return [
    vertex[0] + sign * normalX * halfStroke,
    vertex[1] + sign * normalY * halfStroke,
  ];
}

function _getBoxFromPoints(points: readonly Point2D[]): StockObstacleBox {
  const xs = points.map(([x]) => {
    return x;
  });
  const ys = points.map(([, y]) => {
    return y;
  });
  return {
    xMin: Math.min(...xs),
    xMax: Math.max(...xs),
    yMin: Math.min(...ys),
    yMax: Math.max(...ys),
  };
}

function _getButtSegmentBox(
  start: Point2D,
  end: Point2D,
  halfStroke: number,
): StockObstacleBox {
  const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
  if (length <= 1e-9) {
    return { xMin: start[0], xMax: start[0], yMin: start[1], yMax: start[1] };
  }
  const offsetX = (Math.abs(end[1] - start[1]) / length) * halfStroke;
  const offsetY = (Math.abs(end[0] - start[0]) / length) * halfStroke;
  return {
    xMin: Math.min(start[0], end[0]) - offsetX,
    xMax: Math.max(start[0], end[0]) + offsetX,
    yMin: Math.min(start[1], end[1]) - offsetY,
    yMax: Math.max(start[1], end[1]) + offsetY,
  };
}

function _getVertexMiterBox(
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
  const bisectorX = -(unitIn[0] + unitOut[0]);
  const bisectorY = -(unitIn[1] + unitOut[1]);
  const bisectorLen = Math.hypot(bisectorX, bisectorY);
  const sinHalfAngle =
    Math.hypot(unitIn[0] - unitOut[0], unitIn[1] - unitOut[1]) / 2;
  if (bisectorLen <= 1e-9 || sinHalfAngle <= 1e-9) {
    return undefined;
  }
  const unitBisector: Point2D = [
    bisectorX / bisectorLen,
    bisectorY / bisectorLen,
  ];
  const p1 = _getOuterCorner(vertex, unitIn, unitBisector, halfStroke);
  const p2 = _getOuterCorner(vertex, unitOut, unitBisector, halfStroke);
  if (1 / sinHalfAngle > MITER_LIMIT) {
    return _getBoxFromPoints([vertex, p1, p2]);
  }
  const miterDistance = halfStroke / sinHalfAngle;
  return _getBoxFromPoints([
    vertex,
    p1,
    [
      vertex[0] + unitBisector[0] * miterDistance,
      vertex[1] + unitBisector[1] * miterDistance,
    ],
    p2,
  ]);
}

/**
 * Returns butt-cap edge and 4-vertex SVG miter / 3-vertex bevel corner boxes
 * for a projected catchment footprint polygon, plus `EdgeFilter` 2px dilation.
 */
export function getCatchmentPolygonStrokeBoxes(
  polygon: readonly Point2D[],
  halfStroke: number,
): StockObstacleBox[] {
  const projected: Point2D[] = polygon.map(([x, y]) => {
    return [70 + x * 4.8, 160 + y * 2.8];
  });
  const count = projected.length;
  return projected.flatMap((vertex, index) => {
    const prev = projected[(index + count - 1) % count];
    const next = projected[(index + 1) % count];
    const miter = _getVertexMiterBox(prev, vertex, next, halfStroke);
    return [
      _getButtSegmentBox(vertex, next, halfStroke),
      ...(miter ? [miter] : []),
      {
        xMin: vertex[0] - EDGE_FILTER_DILATE,
        xMax: vertex[0] + EDGE_FILTER_DILATE,
        yMin: vertex[1] - EDGE_FILTER_DILATE,
        yMax: vertex[1] + EDGE_FILTER_DILATE,
      },
    ];
  });
}
