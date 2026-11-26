import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { GrievancePoint } from "../GrievanceRemedyRetestTextGeometry";

type MiterJoinOptions = {
  previousVertex: GrievancePoint;
  vertex: GrievancePoint;
  followingVertex: GrievancePoint;
  halfStroke: number;
};

type PolylinePolygonsOptions = {
  points: readonly GrievancePoint[];
  halfStroke: number;
  closed?: boolean;
};

const SVG_MITER_LIMIT = 4;

function _unitVector(
  from: GrievancePoint,
  to: GrievancePoint,
): GrievancePoint | undefined {
  const deltaX = to.x - from.x;
  const deltaY = to.y - from.y;
  const length = Math.hypot(deltaX, deltaY);
  return length > 1e-9 ? { x: deltaX / length, y: deltaY / length } : undefined;
}

function _getOuterCorner(
  vertex: GrievancePoint,
  unitEdge: GrievancePoint,
  unitBisector: GrievancePoint,
  halfStroke: number,
): GrievancePoint {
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
  start: GrievancePoint,
  end: GrievancePoint,
  halfStroke: number,
): readonly GrievancePoint[] | undefined {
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
}: Readonly<MiterJoinOptions>): readonly GrievancePoint[] | undefined {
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

function _clipPolygonHalfPlane(
  polygon: readonly GrievancePoint[],
  signedDistance: (point: GrievancePoint) => number,
): GrievancePoint[] {
  return polygon.flatMap((current, index) => {
    const prior = polygon[(index - 1 + polygon.length) % polygon.length];
    const currentDist = signedDistance(current);
    const priorDist = signedDistance(prior);
    const currentInside = currentDist >= -1e-9;
    const priorInside = priorDist >= -1e-9;
    const denominator = priorDist - currentDist;
    const intersection =
      currentInside !== priorInside && Math.abs(denominator) > 1e-12
        ? {
            x: prior.x + (priorDist / denominator) * (current.x - prior.x),
            y: prior.y + (priorDist / denominator) * (current.y - prior.y),
          }
        : undefined;
    return [
      ...(intersection ? [intersection] : []),
      ...(currentInside ? [current] : []),
    ];
  });
}

function _getStripBox(
  strip: readonly GrievancePoint[],
  axis: "vertical" | "horizontal",
  band: Readonly<StockSlotLineBox>,
): StockObstacleBox[] {
  if (strip.length === 0) {
    return [];
  }
  const values = strip.map((point) => {
    return axis === "vertical" ? point.y : point.x;
  });
  return axis === "vertical"
    ? [
        {
          xMin: band.xMin,
          xMax: band.xMax,
          yMin: Math.min(...values),
          yMax: Math.max(...values),
        },
      ]
    : [
        {
          xMin: Math.min(...values),
          xMax: Math.max(...values),
          yMin: band.yMin,
          yMax: band.yMax,
        },
      ];
}

/**
 * Returns convex stroked segment quads plus 4-vertex SVG miter quads (or
 * 3-vertex bevel fallbacks when `1 / sinHalfAngle > 4`) for a butt-capped
 * SVG polyline or closed polygon.
 */
export function getGrievancePolylinePolygons(
  options: Readonly<PolylinePolygonsOptions>,
): Array<readonly GrievancePoint[]> {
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
  }).filter((quad): quad is readonly GrievancePoint[] => {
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

/** Slices a convex grievance polygon across both X and Y axes of `band`. */
export function sliceGrievancePolygonForBand(
  points: readonly GrievancePoint[],
  band: Readonly<StockSlotLineBox>,
): StockObstacleBox[] {
  const vertical = _clipPolygonHalfPlane(
    _clipPolygonHalfPlane(points, (point) => {
      return point.x - band.xMin;
    }),
    (point) => {
      return band.xMax - point.x;
    },
  );
  const horizontal = _clipPolygonHalfPlane(
    _clipPolygonHalfPlane(points, (point) => {
      return point.y - band.yMin;
    }),
    (point) => {
      return band.yMax - point.y;
    },
  );
  return [
    ..._getStripBox(vertical, "vertical", band),
    ..._getStripBox(horizontal, "horizontal", band),
  ];
}

/** Slices a grievance circle across both X and Y axes of `band`. */
export function sliceGrievanceCircleForBand(
  cx: number,
  cy: number,
  radius: number,
  band: Readonly<StockSlotLineBox>,
): StockObstacleBox[] {
  const deltaX = Math.abs(Math.max(band.xMin, Math.min(band.xMax, cx)) - cx);
  const deltaY = Math.abs(Math.max(band.yMin, Math.min(band.yMax, cy)) - cy);
  const chordY =
    deltaX < radius ? Math.sqrt(radius * radius - deltaX * deltaX) : 0;
  const chordX =
    deltaY < radius ? Math.sqrt(radius * radius - deltaY * deltaY) : 0;
  return [
    ...(deltaX < radius
      ? [
          {
            xMin: band.xMin,
            xMax: band.xMax,
            yMin: cy - chordY,
            yMax: cy + chordY,
          },
        ]
      : []),
    ...(deltaY < radius
      ? [
          {
            xMin: cx - chordX,
            xMax: cx + chordX,
            yMin: band.yMin,
            yMax: band.yMax,
          },
        ]
      : []),
  ];
}
