import type { StockObstacleBox } from "./getBoundsClearedOfObstacles";

/** A 2D coordinate point in authored stock viewBox space. */
export type StrokePoint = Readonly<{ x: number; y: number }>;

/** Supported SVG line cap styles for stroked segment obstacle bounds. */
export type StrokeLineCap = "butt" | "round";

type StrokeToleranceOptions = {
  minimumLength?: number;
  minimumBisectorLength?: number;
  minimumSinHalfAngle?: number;
};
type StrokeSegmentQuadOptions = {
  startPoint: StrokePoint;
  endPoint: StrokePoint;
  halfStroke: number;
  minimumLength?: number;
};
type StrokeSegmentBoxOptions = StrokeSegmentQuadOptions & {
  lineCap?: StrokeLineCap;
  padDegenerateSegment?: boolean;
};
type StrokeTangentMiterJoinOptions = StrokeToleranceOptions & {
  vertexPoint: StrokePoint;
  incomingDirection: StrokePoint;
  outgoingDirection: StrokePoint;
  halfStroke: number;
};
type StrokeMiterJoinOptions = StrokeToleranceOptions & {
  previousPoint: StrokePoint;
  vertexPoint: StrokePoint;
  nextPoint: StrokePoint;
  halfStroke: number;
};
type StrokeObstaclePolygonsOptions = StrokeToleranceOptions & {
  points: readonly StrokePoint[];
  halfStroke: number;
  closed?: boolean;
};
type StrokeObstacleBoxesOptions = StrokeObstaclePolygonsOptions & {
  lineCap?: StrokeLineCap;
  padDegenerateSegment?: boolean;
};
type CornerBisector = {
  unitBisector: StrokePoint;
  sinHalfAngle: number;
};

const SVG_MITER_LIMIT = 4;
const DEFAULT_EPSILON = 1e-9;

function _normalizeDirection(
  direction: StrokePoint,
  minimumLength: number,
): StrokePoint | undefined {
  const magnitude = Math.hypot(direction.x, direction.y);
  return magnitude > minimumLength
    ? { x: direction.x / magnitude, y: direction.y / magnitude }
    : undefined;
}

function _getOuterCorner(
  vertexPoint: StrokePoint,
  unitEdge: StrokePoint,
  unitBisector: StrokePoint,
  halfStroke: number,
): StrokePoint {
  const normalX = -unitEdge.y;
  const normalY = unitEdge.x;
  const sideSign =
    normalX * unitBisector.x + normalY * unitBisector.y >= 0 ? 1 : -1;
  return {
    x: vertexPoint.x + sideSign * normalX * halfStroke,
    y: vertexPoint.y + sideSign * normalY * halfStroke,
  };
}

function _createBoxFromPoints(
  points: readonly StrokePoint[],
): StockObstacleBox {
  const xCoordinates = points.map((point) => {
    return point.x;
  });
  const yCoordinates = points.map((point) => {
    return point.y;
  });
  return {
    xMin: Math.min(...xCoordinates),
    xMax: Math.max(...xCoordinates),
    yMin: Math.min(...yCoordinates),
    yMax: Math.max(...yCoordinates),
  };
}

function _getJoinIndices(pointCount: number, closed: boolean): number[] {
  const count = closed ? pointCount : Math.max(0, pointCount - 2);
  const offset = closed ? 0 : 1;
  return Array.from({ length: count }, (_item, index) => {
    return index + offset;
  });
}

function _getCornerBisector(
  unitIncoming: StrokePoint,
  unitOutgoing: StrokePoint,
  minimumBisectorLength: number,
  minimumSinHalfAngle: number,
): CornerBisector | undefined {
  const bisectorX = -(unitIncoming.x + unitOutgoing.x);
  const bisectorY = -(unitIncoming.y + unitOutgoing.y);
  const bisectorLength = Math.hypot(bisectorX, bisectorY);
  const sinHalfAngle =
    Math.hypot(
      unitIncoming.x - unitOutgoing.x,
      unitIncoming.y - unitOutgoing.y,
    ) / 2;
  if (
    bisectorLength <= minimumBisectorLength ||
    sinHalfAngle <= minimumSinHalfAngle
  ) {
    return undefined;
  }
  return {
    unitBisector: {
      x: bisectorX / bisectorLength,
      y: bisectorY / bisectorLength,
    },
    sinHalfAngle,
  };
}

function _buildJoinVertices(
  vertexPoint: StrokePoint,
  unitIncoming: StrokePoint,
  unitOutgoing: StrokePoint,
  bisector: Readonly<CornerBisector>,
  halfStroke: number,
): readonly StrokePoint[] {
  const { unitBisector, sinHalfAngle } = bisector;
  const firstCorner = _getOuterCorner(
    vertexPoint,
    unitIncoming,
    unitBisector,
    halfStroke,
  );
  const secondCorner = _getOuterCorner(
    vertexPoint,
    unitOutgoing,
    unitBisector,
    halfStroke,
  );
  if (1 / sinHalfAngle > SVG_MITER_LIMIT) {
    return [vertexPoint, firstCorner, secondCorner];
  }
  const miterDistance = halfStroke / sinHalfAngle;
  return [
    vertexPoint,
    firstCorner,
    {
      x: vertexPoint.x + unitBisector.x * miterDistance,
      y: vertexPoint.y + unitBisector.y * miterDistance,
    },
    secondCorner,
  ];
}

/**
 * Returns the 4-vertex butt-capped stroke quad for one straight segment, or
 * `undefined` when its length does not exceed `minimumLength`.
 *
 * Use it when clipping exact convex stroke quads against text bands, for
 * example diagonal leaders or polygon outlines.
 */
export function getStrokeSegmentQuad(
  options: Readonly<StrokeSegmentQuadOptions>,
): readonly StrokePoint[] | undefined {
  const {
    startPoint,
    endPoint,
    halfStroke,
    minimumLength = DEFAULT_EPSILON,
  } = options;
  const unitDirection = _normalizeDirection(
    { x: endPoint.x - startPoint.x, y: endPoint.y - startPoint.y },
    minimumLength,
  );
  if (!unitDirection) {
    return undefined;
  }
  const offsetX = -unitDirection.y * halfStroke;
  const offsetY = unitDirection.x * halfStroke;
  return [
    { x: startPoint.x + offsetX, y: startPoint.y + offsetY },
    { x: endPoint.x + offsetX, y: endPoint.y + offsetY },
    { x: endPoint.x - offsetX, y: endPoint.y - offsetY },
    { x: startPoint.x - offsetX, y: startPoint.y - offsetY },
  ];
}

/**
 * Returns the axis-aligned obstacle box for one straight stroked segment with
 * butt or round line caps, for example arms or polygon edges in text slots.
 */
export function getStrokeSegmentBox(
  options: Readonly<StrokeSegmentBoxOptions>,
): StockObstacleBox {
  const {
    startPoint,
    endPoint,
    halfStroke,
    lineCap = "butt",
    minimumLength = 0,
    padDegenerateSegment = false,
  } = options;
  const deltaX = endPoint.x - startPoint.x;
  const deltaY = endPoint.y - startPoint.y;
  const segmentLength = Math.hypot(deltaX, deltaY);
  if (segmentLength <= minimumLength) {
    const padding =
      lineCap === "round" || padDegenerateSegment ? halfStroke : 0;
    return {
      xMin: startPoint.x - padding,
      xMax: startPoint.x + padding,
      yMin: startPoint.y - padding,
      yMax: startPoint.y + padding,
    };
  }
  const isRound = lineCap === "round";
  const offsetX = isRound
    ? halfStroke
    : (Math.abs(deltaY) / segmentLength) * halfStroke;
  const offsetY = isRound
    ? halfStroke
    : (Math.abs(deltaX) / segmentLength) * halfStroke;
  return {
    xMin: Math.min(startPoint.x, endPoint.x) - offsetX,
    xMax: Math.max(startPoint.x, endPoint.x) + offsetX,
    yMin: Math.min(startPoint.y, endPoint.y) - offsetY,
    yMax: Math.max(startPoint.y, endPoint.y) + offsetY,
  };
}

/**
 * Returns the 4-vertex SVG miter quad or 3-vertex bevel fallback polygon for
 * a corner defined by vertex position and incoming/outgoing tangent vectors,
 * for example curved path joins.
 */
export function getStrokeTangentMiterJoinPolygon(
  options: Readonly<StrokeTangentMiterJoinOptions>,
): readonly StrokePoint[] | undefined {
  const {
    vertexPoint,
    incomingDirection,
    outgoingDirection,
    halfStroke,
    minimumLength = DEFAULT_EPSILON,
    minimumBisectorLength = DEFAULT_EPSILON,
    minimumSinHalfAngle = DEFAULT_EPSILON,
  } = options;
  const unitIncoming = _normalizeDirection(incomingDirection, minimumLength);
  const unitOutgoing = _normalizeDirection(outgoingDirection, minimumLength);
  if (!unitIncoming || !unitOutgoing) {
    return undefined;
  }
  const bisector = _getCornerBisector(
    unitIncoming,
    unitOutgoing,
    minimumBisectorLength,
    minimumSinHalfAngle,
  );
  if (!bisector) {
    return undefined;
  }
  return _buildJoinVertices(
    vertexPoint,
    unitIncoming,
    unitOutgoing,
    bisector,
    halfStroke,
  );
}

/**
 * Returns the 4-vertex SVG miter quad or 3-vertex bevel fallback polygon for
 * a corner between `previousPoint`, `vertexPoint`, and `nextPoint`, for
 * example polyline elbows or polygon vertices.
 */
export function getStrokeMiterJoinPolygon(
  options: Readonly<StrokeMiterJoinOptions>,
): readonly StrokePoint[] | undefined {
  const { previousPoint, vertexPoint, nextPoint, ...rest } = options;
  return getStrokeTangentMiterJoinPolygon({
    ...rest,
    vertexPoint,
    incomingDirection: {
      x: previousPoint.x - vertexPoint.x,
      y: previousPoint.y - vertexPoint.y,
    },
    outgoingDirection: {
      x: nextPoint.x - vertexPoint.x,
      y: nextPoint.y - vertexPoint.y,
    },
  });
}

/**
 * Returns the axis-aligned bounding box of a corner's SVG miter quad or bevel
 * fallback, for example when clearing individual polyline elbows.
 */
export function getStrokeMiterJoinBox(
  options: Readonly<StrokeMiterJoinOptions>,
): StockObstacleBox | undefined {
  const joinPolygon = getStrokeMiterJoinPolygon(options);
  return joinPolygon ? _createBoxFromPoints(joinPolygon) : undefined;
}

/**
 * Returns convex butt-capped segment quads plus 4-vertex SVG miter quads (or
 * 3-vertex bevel fallbacks when `1 / sinHalfAngle > 4`) for a stroked open
 * polyline or closed polygon, for example route paths or region outlines.
 */
export function getStrokeObstaclePolygons(
  options: Readonly<StrokeObstaclePolygonsOptions>,
): Array<readonly StrokePoint[]> {
  const { points, halfStroke, closed = false, ...tolerances } = options;
  if (points.length < 2) {
    return [];
  }
  const segmentCount = closed ? points.length : points.length - 1;
  const segmentQuads = Array.from({ length: segmentCount }, (_item, index) => {
    return getStrokeSegmentQuad({
      startPoint: points[index],
      endPoint: points[(index + 1) % points.length],
      halfStroke,
      minimumLength: tolerances.minimumLength,
    });
  }).filter((quad): quad is readonly StrokePoint[] => {
    return quad !== undefined;
  });
  const joinPolygons = _getJoinIndices(points.length, closed).flatMap(
    (index) => {
      const polygon = getStrokeMiterJoinPolygon({
        ...tolerances,
        previousPoint: points[(index - 1 + points.length) % points.length],
        vertexPoint: points[index],
        nextPoint: points[(index + 1) % points.length],
        halfStroke,
      });
      return polygon ? [polygon] : [];
    },
  );
  return [...segmentQuads, ...joinPolygons];
}

/**
 * Returns per-segment bounding boxes plus 4-vertex SVG miter (or 3-vertex
 * bevel fallback) corner boxes for a stroked open polyline or closed polygon,
 * for example brackets or closed outlines in stock text slot producers.
 */
export function getStrokeObstacleBoxes(
  options: Readonly<StrokeObstacleBoxesOptions>,
): StockObstacleBox[] {
  const {
    points,
    halfStroke,
    lineCap = "butt",
    closed = false,
    padDegenerateSegment = false,
    ...tolerances
  } = options;
  if (points.length < 2) {
    return [];
  }
  const segmentCount = closed ? points.length : points.length - 1;
  const segmentBoxes = Array.from({ length: segmentCount }, (_item, index) => {
    return getStrokeSegmentBox({
      startPoint: points[index],
      endPoint: points[(index + 1) % points.length],
      halfStroke,
      lineCap,
      minimumLength: tolerances.minimumLength,
      padDegenerateSegment,
    });
  });
  const joinBoxes = _getJoinIndices(points.length, closed).flatMap((index) => {
    const cornerBox = getStrokeMiterJoinBox({
      ...tolerances,
      previousPoint: points[(index - 1 + points.length) % points.length],
      vertexPoint: points[index],
      nextPoint: points[(index + 1) % points.length],
      halfStroke,
    });
    return cornerBox ? [cornerBox] : [];
  });
  return [...segmentBoxes, ...joinBoxes];
}
