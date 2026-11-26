import type {
  ConsentMotionKind,
  ConsentSegment,
} from "../ReferralConsentWithdrawalTextGeometry";
import type {
  ConsentObstacle,
  ConsentPoint,
} from "./clearConsentObstacleBands";

type MiterJoinOptions = {
  previousVertex: ConsentPoint;
  vertex: ConsentPoint;
  followingVertex: ConsentPoint;
  halfStroke: number;
};

type PolylineObstacleOptions = {
  points: readonly ConsentPoint[];
  halfStroke: number;
  kind: "box" | "shape" | "static";
  motions: readonly ConsentMotionKind[];
};

const SVG_MITER_LIMIT = 4;

function _unitVector(
  from: ConsentPoint,
  to: ConsentPoint,
): ConsentPoint | undefined {
  const deltaX = to.x - from.x;
  const deltaY = to.y - from.y;
  const distance = Math.hypot(deltaX, deltaY);
  return distance > 1e-9
    ? { x: deltaX / distance, y: deltaY / distance }
    : undefined;
}

function _createSegmentQuad(
  start: ConsentPoint,
  end: ConsentPoint,
  halfStroke: number,
): readonly ConsentPoint[] | undefined {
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

function _getOuterCorner(
  vertex: ConsentPoint,
  unitEdge: ConsentPoint,
  unitBisector: ConsentPoint,
  halfStroke: number,
): ConsentPoint {
  const normalX = -unitEdge.y;
  const normalY = unitEdge.x;
  const sign =
    normalX * unitBisector.x + normalY * unitBisector.y >= 0 ? 1 : -1;
  return {
    x: vertex.x + sign * normalX * halfStroke,
    y: vertex.y + sign * normalY * halfStroke,
  };
}

function _createCornerJoinPolygon({
  previousVertex,
  vertex,
  followingVertex,
  halfStroke,
}: Readonly<MiterJoinOptions>): readonly ConsentPoint[] | undefined {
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

/** Creates stroked segment and SVG miter (or bevel) polyline obstacles. */
export function getConsentPolylinePolygons(
  options: Readonly<PolylineObstacleOptions>,
): ConsentObstacle[] {
  const { points, halfStroke, kind, motions } = options;
  if (points.length < 2) {
    return [];
  }
  const segments = Array.from(
    { length: points.length - 1 },
    (_unused, index) => {
      return _createSegmentQuad(points[index], points[index + 1], halfStroke);
    },
  ).filter((quad): quad is readonly ConsentPoint[] => {
    return quad !== undefined;
  });
  const joins = Array.from(
    { length: Math.max(0, points.length - 2) },
    (_unused, index) => {
      return _createCornerJoinPolygon({
        previousVertex: points[index],
        vertex: points[index + 1],
        followingVertex: points[index + 2],
        halfStroke,
      });
    },
  ).filter((polygon): polygon is readonly ConsentPoint[] => {
    return polygon !== undefined;
  });
  return [...segments, ...joins].map((polygon) => {
    return { shape: "polygon", points: polygon, kind, motions };
  });
}

/** Creates round-capped segment obstacles (quad plus endpoint circles). */
export function createConsentRoundSegmentObstacles(
  segment: ConsentSegment,
  halfStroke: number,
  kind: "box" | "shape" | "static",
): ConsentObstacle[] {
  const motions: readonly ConsentMotionKind[] = segment.isMoving
    ? ["entrance"]
    : [];
  const quad = _createSegmentQuad(
    { x: segment.x1, y: segment.y1 },
    { x: segment.x2, y: segment.y2 },
    halfStroke,
  );
  return [
    ...(quad
      ? [{ shape: "polygon" as const, points: quad, kind, motions }]
      : []),
    {
      shape: "circle",
      cx: segment.x1,
      cy: segment.y1,
      radius: halfStroke,
      kind,
      motions,
    },
    {
      shape: "circle",
      cx: segment.x2,
      cy: segment.y2,
      radius: halfStroke,
      kind,
      motions,
    },
  ];
}
