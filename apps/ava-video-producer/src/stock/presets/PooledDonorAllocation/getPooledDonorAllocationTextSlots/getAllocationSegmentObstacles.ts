import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";

type AllocationPoint2D = {
  x: number;
  y: number;
};

/** Butt-capped stroked line segment in authored viewBox coordinates. */
export type AllocationStrokedSegment = {
  start: AllocationPoint2D;
  end: AllocationPoint2D;
  halfStroke: number;
};

/** Static boxes and diagonal stroked segments collected for one pose. */
export type AllocationPoseObstacles = {
  boxes: readonly StockObstacleBox[];
  segments: readonly AllocationStrokedSegment[];
};

type MiterCornerOptions = {
  before: AllocationPoint2D;
  vertex: AllocationPoint2D;
  after: AllocationPoint2D;
  halfStroke: number;
};

const SVG_MITER_LIMIT = 4;

function _clipPolygonHalfPlane(
  polygon: readonly AllocationPoint2D[],
  isInside: (point: AllocationPoint2D) => boolean,
  intersect: (
    first: AllocationPoint2D,
    second: AllocationPoint2D,
  ) => AllocationPoint2D,
): AllocationPoint2D[] {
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
  polygon: readonly AllocationPoint2D[],
  axis: "x" | "y",
  minimum: number,
  maximum: number,
): AllocationPoint2D[] {
  const cross = (
    first: AllocationPoint2D,
    second: AllocationPoint2D,
    boundary: number,
  ): AllocationPoint2D => {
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
  segment: Readonly<AllocationStrokedSegment>,
): AllocationPoint2D[] {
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
  polygon: readonly AllocationPoint2D[],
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
  vertex: Readonly<AllocationPoint2D>,
  unitEdge: Readonly<AllocationPoint2D>,
  unitBisector: Readonly<AllocationPoint2D>,
  halfStroke: number,
): AllocationPoint2D {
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
  origin: Readonly<AllocationPoint2D>,
  target: Readonly<AllocationPoint2D>,
): AllocationPoint2D | undefined {
  const length = Math.hypot(target.x - origin.x, target.y - origin.y);
  if (length === 0) {
    return undefined;
  }
  return {
    x: (target.x - origin.x) / length,
    y: (target.y - origin.y) / length,
  };
}

function _getAllocationMiterCornerBox(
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

/** Builds miter-join boxes and stroked segments for an open SVG polyline. */
export function getAllocationPolylineObstacles(
  points: readonly AllocationPoint2D[],
  halfStroke: number,
): AllocationPoseObstacles {
  const segments = points.slice(0, -1).map((start, index) => {
    return { start, end: points[index + 1], halfStroke };
  });
  const miters = points.slice(1, -1).flatMap((vertex, index) => {
    const miter = _getAllocationMiterCornerBox({
      before: points[index],
      vertex,
      after: points[index + 2],
      halfStroke,
    });
    return miter ? [miter] : [];
  });
  return { boxes: miters, segments };
}

/** Clips diagonal stroked segments tightly against each text band. */
export function getClippedAllocationSegmentBoxes(
  segments: readonly AllocationStrokedSegment[],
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
