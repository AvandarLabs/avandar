import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { PlannerCellBox } from "../PersonLedSupportCalendarTextGeometry";

type PlannerPoint2D = {
  x: number;
  y: number;
};

type PlannerStrokedSegment = {
  start: PlannerPoint2D;
  end: PlannerPoint2D;
  halfStroke: number;
};

/** Static and diagonal-segment obstacles collected for one frame pose. */
export type PlannerPoseObstacles = {
  boxes: readonly StockObstacleBox[];
  segments: readonly PlannerStrokedSegment[];
};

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

function _getQuadFromSegment(
  segment: Readonly<PlannerStrokedSegment>,
): PlannerPoint2D[] {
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

function _getOuterCorner(
  vertex: Readonly<PlannerPoint2D>,
  unitEdge: Readonly<PlannerPoint2D>,
  unitBisector: Readonly<PlannerPoint2D>,
  halfStroke: number,
): PlannerPoint2D {
  const normalX = -unitEdge.y;
  const normalY = unitEdge.x;
  const sign =
    normalX * unitBisector.x + normalY * unitBisector.y >= 0 ? 1 : -1;
  return {
    x: vertex.x + sign * normalX * halfStroke,
    y: vertex.y + sign * normalY * halfStroke,
  };
}

function _getUnitVector(
  origin: Readonly<PlannerPoint2D>,
  target: Readonly<PlannerPoint2D>,
): PlannerPoint2D | undefined {
  const length = Math.hypot(target.x - origin.x, target.y - origin.y);
  if (length === 0) {
    return undefined;
  }
  return {
    x: (target.x - origin.x) / length,
    y: (target.y - origin.y) / length,
  };
}

function _getPlannerMiterCornerBox(
  options: Readonly<MiterCornerOptions>,
): StockObstacleBox | undefined {
  const { before, vertex, after, halfStroke } = options;
  const unitIn = _getUnitVector(vertex, before);
  const unitOut = _getUnitVector(vertex, after);
  if (!unitIn || !unitOut) {
    return undefined;
  }
  const bisectorX = -(unitIn.x + unitOut.x);
  const bisectorY = -(unitIn.y + unitOut.y);
  const bisectorLength = Math.hypot(bisectorX, bisectorY);
  const sinHalfAngle =
    Math.hypot(unitIn.x - unitOut.x, unitIn.y - unitOut.y) / 2;
  if (bisectorLength <= 1e-12 || sinHalfAngle <= 0) {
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
  const miterDistance = halfStroke / sinHalfAngle;
  const tip = {
    x: vertex.x + unitBisector.x * miterDistance,
    y: vertex.y + unitBisector.y * miterDistance,
  };
  const points =
    1 / sinHalfAngle <= SVG_MITER_LIMIT
      ? [vertex, firstCorner, tip, secondCorner]
      : [vertex, firstCorner, secondCorner];
  return _getBoxFromPolygon(points);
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
    const miter = _getPlannerMiterCornerBox({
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
