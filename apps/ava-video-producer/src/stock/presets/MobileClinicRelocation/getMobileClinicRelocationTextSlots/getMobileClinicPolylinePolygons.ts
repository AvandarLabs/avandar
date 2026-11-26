import type { MobileClinicPoint } from "../MobileClinicRelocationTextGeometry";

type MiterJoinOptions = {
  previousVertex: MobileClinicPoint;
  vertex: MobileClinicPoint;
  followingVertex: MobileClinicPoint;
  halfStroke: number;
};

type PolylinePolygonsOptions = {
  points: readonly MobileClinicPoint[];
  halfStroke: number;
  closed?: boolean;
};

const SVG_MITER_LIMIT = 4;

function _unitVector(
  from: MobileClinicPoint,
  to: MobileClinicPoint,
): MobileClinicPoint | undefined {
  const deltaX = to.x - from.x;
  const deltaY = to.y - from.y;
  const length = Math.hypot(deltaX, deltaY);
  return length > 1e-9 ? { x: deltaX / length, y: deltaY / length } : undefined;
}

function _getOuterCorner(
  vertex: MobileClinicPoint,
  unitEdge: MobileClinicPoint,
  unitBisector: MobileClinicPoint,
  halfStroke: number,
): MobileClinicPoint {
  const normalX = -unitEdge.y;
  const normalY = unitEdge.x;
  const sign =
    normalX * unitBisector.x + normalY * unitBisector.y >= 0 ? 1 : -1;
  return {
    x: vertex.x + sign * normalX * halfStroke,
    y: vertex.y + sign * normalY * halfStroke,
  };
}

function _createSegmentQuad(
  start: MobileClinicPoint,
  end: MobileClinicPoint,
  halfStroke: number,
): readonly MobileClinicPoint[] | undefined {
  const unit = _unitVector(start, end);
  if (!unit) {
    return undefined;
  }
  const offsetX = -unit.y * halfStroke;
  const offsetY = unit.x * halfStroke;
  return [
    { x: start.x + offsetX, y: start.y + offsetY },
    { x: end.x + offsetX, y: end.y + offsetY },
    { x: end.x - offsetX, y: end.y - offsetY },
    { x: start.x - offsetX, y: start.y - offsetY },
  ];
}

function _createCornerJoinPolygon({
  previousVertex,
  vertex,
  followingVertex,
  halfStroke,
}: Readonly<MiterJoinOptions>): readonly MobileClinicPoint[] | undefined {
  const unitIn = _unitVector(vertex, previousVertex);
  const unitOut = _unitVector(vertex, followingVertex);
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
    return [vertex, firstCorner, secondCorner];
  }
  const miterDistance = halfStroke / sinHalfAngle;
  return [
    vertex,
    firstCorner,
    {
      x: vertex.x + unitBisector.x * miterDistance,
      y: vertex.y + unitBisector.y * miterDistance,
    },
    secondCorner,
  ];
}

/**
 * Returns convex stroked segment quads plus 4-vertex SVG miter quads (or
 * 3-vertex bevel fallbacks when `1 / sinHalfAngle > 4`) for a polyline.
 */
export function getMobileClinicPolylinePolygons(
  options: Readonly<PolylinePolygonsOptions>,
): Array<readonly MobileClinicPoint[]> {
  const { points, halfStroke, closed = false } = options;
  if (points.length < 2) {
    return [];
  }
  const segmentCount = closed ? points.length : points.length - 1;
  const segmentQuads = Array.from({ length: segmentCount }, (_item, index) => {
    return _createSegmentQuad(
      points[index],
      points[(index + 1) % points.length],
      halfStroke,
    );
  }).filter((quad): quad is readonly MobileClinicPoint[] => {
    return quad !== undefined;
  });
  const joinIndices = closed
    ? points.map((_point, index) => {
        return index;
      })
    : Array.from({ length: Math.max(0, points.length - 2) }, (_item, index) => {
        return index + 1;
      });
  const joinPolygons = joinIndices.flatMap((index) => {
    const polygon = _createCornerJoinPolygon({
      previousVertex: points[(index - 1 + points.length) % points.length],
      vertex: points[index],
      followingVertex: points[(index + 1) % points.length],
      halfStroke,
    });
    return polygon ? [polygon] : [];
  });
  return [...segmentQuads, ...joinPolygons];
}
