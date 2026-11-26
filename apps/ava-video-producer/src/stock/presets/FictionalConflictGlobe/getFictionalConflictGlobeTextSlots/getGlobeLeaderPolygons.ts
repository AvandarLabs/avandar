import type { GlobePoint } from "../FictionalConflictGlobeTextGeometry";

type MiterJoinOptions = {
  previousVertex: GlobePoint;
  vertex: GlobePoint;
  followingVertex: GlobePoint;
  halfStroke: number;
};

const SVG_MITER_LIMIT = 4;

function _unitVector(from: GlobePoint, to: GlobePoint): GlobePoint | undefined {
  const deltaX = to.x - from.x;
  const deltaY = to.y - from.y;
  const length = Math.hypot(deltaX, deltaY);
  return length > 1e-9 ? { x: deltaX / length, y: deltaY / length } : undefined;
}

function _getOuterCorner(
  vertex: GlobePoint,
  unitEdge: GlobePoint,
  unitBisector: GlobePoint,
  halfStroke: number,
): GlobePoint {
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
  start: GlobePoint,
  end: GlobePoint,
  halfStroke: number,
): readonly GlobePoint[] | undefined {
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
}: Readonly<MiterJoinOptions>): readonly GlobePoint[] | undefined {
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

function _parseLeaderPoints(pathData: string): GlobePoint[] {
  const vertices = [...pathData.matchAll(/[ML]([\d.e+-]+) ([\d.e+-]+)/g)].map(
    (match) => {
      return { x: Number(match[1]), y: Number(match[2]) };
    },
  );
  const horizontalMatch = pathData.match(/H([\d.e+-]+)/);
  return horizontalMatch && vertices.length > 0
    ? [
        ...vertices,
        {
          x: Number(horizontalMatch[1]),
          y: vertices[vertices.length - 1].y,
        },
      ]
    : vertices;
}

/**
 * Parses a bent leader path into convex stroked segment quads plus 4-vertex
 * SVG miter quads (or 3-vertex bevel fallbacks when `1 / sinHalfAngle > 4`).
 */
export function getGlobeLeaderPolygons(
  pathData: string,
  halfStroke: number,
): Array<readonly GlobePoint[]> {
  const points = _parseLeaderPoints(pathData);
  if (points.length < 2) {
    return [];
  }
  const segmentQuads = points
    .slice(1)
    .map((end, index) => {
      return _createSegmentQuad(points[index], end, halfStroke);
    })
    .filter((quad): quad is readonly GlobePoint[] => {
      return quad !== undefined;
    });
  const joinPolygons = points.slice(1, -1).flatMap((vertex, index) => {
    const polygon = _createCornerJoinPolygon({
      previousVertex: points[index],
      vertex,
      followingVertex: points[index + 2],
      halfStroke,
    });
    return polygon ? [polygon] : [];
  });
  return [...segmentQuads, ...joinPolygons];
}
