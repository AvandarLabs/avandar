import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { PlannerCellBox } from "../PersonLedSupportCalendarTextGeometry";

/** 2D point in authored SVG viewBox coordinates. */
export type PlannerPoint2D = Readonly<{
  x: number;
  y: number;
}>;

/** Butt-capped stroked line segment in authored viewBox coordinates. */
export type PlannerStrokedSegment = Readonly<{
  start: PlannerPoint2D;
  end: PlannerPoint2D;
  halfStroke: number;
}>;

/** Static and diagonal-segment obstacles collected for one frame pose. */
export type PlannerPoseObstacles = Readonly<{
  boxes: readonly StockObstacleBox[];
  segments: readonly PlannerStrokedSegment[];
}>;

type MiterCornerOptions = {
  before: PlannerPoint2D;
  vertex: PlannerPoint2D;
  after: PlannerPoint2D;
  halfStroke: number;
};

const SVG_MITER_LIMIT = 4;

function _clipPolygonHalfPlane(
  polygon: readonly PlannerPoint2D[],
  isInside: (point: PlannerPoint2D) => boolean,
  intersect: (first: PlannerPoint2D, second: PlannerPoint2D) => PlannerPoint2D,
): PlannerPoint2D[] {
  if (polygon.length === 0) {
    return [];
  }
  return polygon.flatMap((current, index) => {
    const previous = polygon[(index + polygon.length - 1) % polygon.length];
    const currentInside = isInside(current);
    const previousInside = isInside(previous);
    if (currentInside && previousInside) {
      return [current];
    }
    if (currentInside) {
      return [intersect(previous, current), current];
    }
    if (previousInside) {
      return [intersect(previous, current)];
    }
    return [];
  });
}

function _clipPolygonToInterval(
  polygon: readonly PlannerPoint2D[],
  axis: "x" | "y",
  minimum: number,
  maximum: number,
): PlannerPoint2D[] {
  const cross = (
    first: PlannerPoint2D,
    second: PlannerPoint2D,
    boundary: number,
  ): PlannerPoint2D => {
    const span = second[axis] - first[axis];
    const ratio = span === 0 ? 0 : (boundary - first[axis]) / span;
    return {
      x: axis === "x" ? boundary : first.x + (second.x - first.x) * ratio,
      y: axis === "y" ? boundary : first.y + (second.y - first.y) * ratio,
    };
  };
  const aboveMin = _clipPolygonHalfPlane(
    polygon,
    (point) => {
      return point[axis] >= minimum;
    },
    (first, second) => {
      return cross(first, second, minimum);
    },
  );
  return _clipPolygonHalfPlane(
    aboveMin,
    (point) => {
      return point[axis] <= maximum;
    },
    (first, second) => {
      return cross(first, second, maximum);
    },
  );
}

function _getQuadFromSegment(segment: PlannerStrokedSegment): PlannerPoint2D[] {
  const { start, end, halfStroke } = segment;
  const deltaX = end.x - start.x;
  const deltaY = end.y - start.y;
  const length = Math.hypot(deltaX, deltaY);
  if (length === 0) {
    return [];
  }
  const normalX = (-deltaY / length) * halfStroke;
  const normalY = (deltaX / length) * halfStroke;
  return [
    { x: start.x + normalX, y: start.y + normalY },
    { x: end.x + normalX, y: end.y + normalY },
    { x: end.x - normalX, y: end.y - normalY },
    { x: start.x - normalX, y: start.y - normalY },
  ];
}

function _getBoxFromPolygon(
  polygon: readonly PlannerPoint2D[],
): StockObstacleBox | undefined {
  if (polygon.length === 0) {
    return undefined;
  }
  const xs = polygon.map((point) => {
    return point.x;
  });
  const ys = polygon.map((point) => {
    return point.y;
  });
  return {
    xMin: Math.min(...xs),
    xMax: Math.max(...xs),
    yMin: Math.min(...ys),
    yMax: Math.max(...ys),
  };
}

/** Computes exact SVG miter-join bounding box for `strokeMiterlimit="4"`. */
export function getPlannerMiterCornerBox(
  options: Readonly<MiterCornerOptions>,
): StockObstacleBox | undefined {
  const { before, vertex, after, halfStroke } = options;
  const incomingX = before.x - vertex.x;
  const incomingY = before.y - vertex.y;
  const outgoingX = after.x - vertex.x;
  const outgoingY = after.y - vertex.y;
  const incomingLength = Math.hypot(incomingX, incomingY);
  const outgoingLength = Math.hypot(outgoingX, outgoingY);
  if (incomingLength === 0 || outgoingLength === 0) {
    return undefined;
  }
  const unitInX = incomingX / incomingLength;
  const unitInY = incomingY / incomingLength;
  const unitOutX = outgoingX / outgoingLength;
  const unitOutY = outgoingY / outgoingLength;
  const bisectorX = -(unitInX + unitOutX);
  const bisectorY = -(unitInY + unitOutY);
  const bisectorLength = Math.hypot(bisectorX, bisectorY);
  const sinHalfAngle = Math.hypot(unitInX - unitOutX, unitInY - unitOutY) / 2;
  if (
    bisectorLength <= 0 ||
    sinHalfAngle <= 0 ||
    1 / sinHalfAngle > SVG_MITER_LIMIT
  ) {
    return undefined;
  }
  const miterDistance = halfStroke / sinHalfAngle;
  const tipX = vertex.x + (bisectorX / bisectorLength) * miterDistance;
  const tipY = vertex.y + (bisectorY / bisectorLength) * miterDistance;
  return {
    xMin: Math.min(vertex.x, tipX),
    xMax: Math.max(vertex.x, tipX),
    yMin: Math.min(vertex.y, tipY),
    yMax: Math.max(vertex.y, tipY),
  };
}

/** Builds four stroked edge boxes for an unfilled rectangle outline. */
export function getPlannerRectBorderBoxes(
  rect: Readonly<PlannerCellBox>,
  halfStroke: number,
): StockObstacleBox[] {
  return [
    {
      xMin: rect.x - halfStroke,
      xMax: rect.x + rect.width + halfStroke,
      yMin: rect.y - halfStroke,
      yMax: rect.y + halfStroke,
    },
    {
      xMin: rect.x - halfStroke,
      xMax: rect.x + rect.width + halfStroke,
      yMin: rect.y + rect.height - halfStroke,
      yMax: rect.y + rect.height + halfStroke,
    },
    {
      xMin: rect.x - halfStroke,
      xMax: rect.x + halfStroke,
      yMin: rect.y - halfStroke,
      yMax: rect.y + rect.height + halfStroke,
    },
    {
      xMin: rect.x + rect.width - halfStroke,
      xMax: rect.x + rect.width + halfStroke,
      yMin: rect.y - halfStroke,
      yMax: rect.y + rect.height + halfStroke,
    },
  ];
}

/** Builds miter-join boxes and stroked segments for an open SVG polyline. */
export function getPlannerPolylineObstacles(
  points: readonly PlannerPoint2D[],
  halfStroke: number,
): PlannerPoseObstacles {
  const segments = points.slice(0, -1).map((start, index) => {
    return { start, end: points[index + 1], halfStroke };
  });
  const miters = points.slice(1, -1).flatMap((vertex, index) => {
    const miter = getPlannerMiterCornerBox({
      before: points[index],
      vertex,
      after: points[index + 2],
      halfStroke,
    });
    return miter ? [miter] : [];
  });
  return { boxes: miters, segments };
}

/**
 * Clips diagonal stroked segments against text line bands so diagonal arms
 * and leaders tighten exact horizontal and vertical clearance.
 */
export function getClippedSegmentBoxesForBands(
  segments: readonly PlannerStrokedSegment[],
  bands: readonly StockSlotLineBox[],
): StockObstacleBox[] {
  return segments.flatMap((segment) => {
    const quad = _getQuadFromSegment(segment);
    if (quad.length === 0) {
      return [];
    }
    return bands.flatMap((band) => {
      const horiz = _getBoxFromPolygon(
        _clipPolygonToInterval(quad, "y", band.yMin, band.yMax),
      );
      const vert = _getBoxFromPolygon(
        _clipPolygonToInterval(quad, "x", band.xMin, band.xMax),
      );
      return [...(horiz ? [horiz] : []), ...(vert ? [vert] : [])];
    });
  });
}
