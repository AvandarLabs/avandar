import type {
  ShelfMotionKind,
  ShelfObstacle,
  ShelfPoint,
} from "../RetailShelfReplenishmentTextGeometry";

type MiterJoinOptions = {
  previousVertex: ShelfPoint;
  vertex: ShelfPoint;
  followingVertex: ShelfPoint;
  halfStroke: number;
};

type PolylineObstacleOptions = {
  points: readonly ShelfPoint[];
  halfStroke: number;
  kind: "box" | "shape" | "static";
  motions: readonly ShelfMotionKind[];
  roundCaps?: boolean;
};

const SVG_MITER_LIMIT = 4;

function _unitVector(from: ShelfPoint, to: ShelfPoint): ShelfPoint | undefined {
  const deltaX = to.x - from.x;
  const deltaY = to.y - from.y;
  const distance = Math.hypot(deltaX, deltaY);
  return distance > 1e-9
    ? { x: deltaX / distance, y: deltaY / distance }
    : undefined;
}

function _createSegmentQuad(
  start: ShelfPoint,
  end: ShelfPoint,
  halfStroke: number,
): readonly ShelfPoint[] | undefined {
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
  vertex: ShelfPoint,
  unitEdge: ShelfPoint,
  unitBisector: ShelfPoint,
  halfStroke: number,
): ShelfPoint {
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
}: Readonly<MiterJoinOptions>): readonly ShelfPoint[] | undefined {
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

function _createRoundCapObstacles(
  points: readonly ShelfPoint[],
  halfStroke: number,
  kind: "box" | "shape" | "static",
  motions: readonly ShelfMotionKind[],
): ShelfObstacle[] {
  const first = points[0];
  const last = points[points.length - 1];
  return [
    {
      shape: "circle",
      cx: first.x,
      cy: first.y,
      radius: halfStroke,
      kind,
      motions,
    },
    {
      shape: "circle",
      cx: last.x,
      cy: last.y,
      radius: halfStroke,
      kind,
      motions,
    },
  ];
}

/** Creates stroked segment and SVG miter (or bevel) polyline obstacles. */
export function getShelfPolylinePolygons(
  options: Readonly<PolylineObstacleOptions>,
): ShelfObstacle[] {
  const { points, halfStroke, kind, motions, roundCaps = false } = options;
  if (points.length < 2) {
    return [];
  }
  const segments = Array.from(
    { length: points.length - 1 },
    (_unused, index) => {
      return _createSegmentQuad(points[index], points[index + 1], halfStroke);
    },
  ).filter((quad): quad is readonly ShelfPoint[] => {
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
  ).filter((polygon): polygon is readonly ShelfPoint[] => {
    return polygon !== undefined;
  });
  const polygons: ShelfObstacle[] = [...segments, ...joins].map((polygon) => {
    return { shape: "polygon", points: polygon, kind, motions };
  });
  return roundCaps
    ? [
        ...polygons,
        ..._createRoundCapObstacles(points, halfStroke, kind, motions),
      ]
    : polygons;
}
