import type { LocationPoint } from "../LocationUncertaintyBoundaryTextGeometry";

type MiterJoinOptions = {
  previousVertex: LocationPoint;
  vertex: LocationPoint;
  followingVertex: LocationPoint;
  halfStroke: number;
};

type PolylinePolygonsOptions = {
  points: readonly LocationPoint[];
  halfStroke: number;
  closed?: boolean;
};

const SVG_MITER_LIMIT = 4;

function _unitVector(
  from: LocationPoint,
  to: LocationPoint,
): LocationPoint | undefined {
  const deltaX = to.x - from.x;
  const deltaY = to.y - from.y;
  const length = Math.hypot(deltaX, deltaY);
  return length > 1e-9 ? { x: deltaX / length, y: deltaY / length } : undefined;
}

function _getOuterCorner(
  vertex: LocationPoint,
  unitEdge: LocationPoint,
  unitBisector: LocationPoint,
  halfStroke: number,
): LocationPoint {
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
  start: LocationPoint,
  end: LocationPoint,
  halfStroke: number,
): readonly LocationPoint[] | undefined {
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
}: Readonly<MiterJoinOptions>): readonly LocationPoint[] | undefined {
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
 * 3-vertex bevel fallbacks when `1 / sinHalfAngle > 4`) for a butt-capped
 * SVG polyline or closed polygon.
 */
export function getLocationPolylinePolygons(
  options: Readonly<PolylinePolygonsOptions>,
): Array<readonly LocationPoint[]> {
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
  }).filter((quad): quad is readonly LocationPoint[] => {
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

/** Returns butt-capped stroke quads for one location accounting bracket. */
export function getLocationBracketPolygons(
  bracketX: number,
  bracketY: number,
  halfStroke: number,
): Array<readonly LocationPoint[]> {
  return getLocationPolylinePolygons({
    points: [
      { x: bracketX, y: bracketY },
      { x: bracketX + 12, y: bracketY },
      { x: bracketX + 12, y: bracketY + 20 },
      { x: bracketX, y: bracketY + 20 },
    ],
    halfStroke,
  });
}
