import { prop } from "@avandar/utils";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { GisPoint } from "../GisLayerIntersectionTallyTextGeometry";

/** Stroked line segment in SVG viewBox coordinates with half-stroke width. */
export type GisStrokedSegment = {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  halfStroke: number;
};

/** Opaque circular obstacle in SVG viewBox coordinates. */
export type GisCircleObstacle = {
  cx: number;
  cy: number;
  radius: number;
};

/** Combined obstacle geometry collected for one GIS frame pose. */
export type GisPoseObstacles = {
  boxes: StockObstacleBox[];
  segments: GisStrokedSegment[];
  circles: GisCircleObstacle[];
};

const SVG_MITER_LIMIT = 4;

function _getBoxFromPoints(
  points: readonly GisPoint[],
): StockObstacleBox | undefined {
  if (points.length === 0) {
    return undefined;
  }
  const xs = points.map(prop("x"));
  const ys = points.map(prop("y"));
  return {
    xMin: Math.min(...xs),
    xMax: Math.max(...xs),
    yMin: Math.min(...ys),
    yMax: Math.max(...ys),
  };
}

function _getOuterCorner(
  vertex: Readonly<GisPoint>,
  unitEdge: Readonly<GisPoint>,
  unitBisector: Readonly<GisPoint>,
  halfStroke: number,
): GisPoint {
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
  origin: Readonly<GisPoint>,
  target: Readonly<GisPoint>,
): GisPoint | undefined {
  const length = Math.hypot(target.x - origin.x, target.y - origin.y);
  if (length === 0) {
    return undefined;
  }
  return {
    x: (target.x - origin.x) / length,
    y: (target.y - origin.y) / length,
  };
}

function _getVertexMiterBox(
  previousVertex: Readonly<GisPoint>,
  vertex: Readonly<GisPoint>,
  nextVertex: Readonly<GisPoint>,
  halfStroke: number,
): StockObstacleBox | undefined {
  const unitIn = _getUnitVector(vertex, previousVertex);
  const unitOut = _getUnitVector(vertex, nextVertex);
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
  return _getBoxFromPoints(points);
}

/** Converts a closed stroked polygon into edge segments and join boxes. */
export function getGisClosedPolygonObstacles(
  vertices: readonly GisPoint[],
  halfStroke: number,
): Pick<GisPoseObstacles, "boxes" | "segments"> {
  const count = vertices.length;
  const segments: GisStrokedSegment[] = vertices.map((start, index) => {
    const end = vertices[(index + 1) % count];
    return { x1: start.x, y1: start.y, x2: end.x, y2: end.y, halfStroke };
  });
  const boxes = vertices.flatMap((vertex, index) => {
    const previousVertex = vertices[(index - 1 + count) % count];
    const nextVertex = vertices[(index + 1) % count];
    const corner = _getVertexMiterBox(
      previousVertex,
      vertex,
      nextVertex,
      halfStroke,
    );
    return corner ? [corner] : [];
  });
  return { boxes, segments };
}

/** Shifts all pose obstacle boxes, segments, and circles by `(-dx, -dy)`. */
export function shiftGisPoseObstacles(
  obstacles: Readonly<GisPoseObstacles>,
  deltaX: number,
  deltaY: number,
): GisPoseObstacles {
  return {
    boxes: obstacles.boxes.map((box) => {
      return {
        xMin: box.xMin - deltaX,
        xMax: box.xMax - deltaX,
        yMin: box.yMin - deltaY,
        yMax: box.yMax - deltaY,
      };
    }),
    segments: obstacles.segments.map((segment) => {
      return {
        ...segment,
        x1: segment.x1 - deltaX,
        y1: segment.y1 - deltaY,
        x2: segment.x2 - deltaX,
        y2: segment.y2 - deltaY,
      };
    }),
    circles: obstacles.circles.map((circle) => {
      return {
        ...circle,
        cx: circle.cx - deltaX,
        cy: circle.cy - deltaY,
      };
    }),
  };
}

function _clipHalfPlane(
  polygon: readonly GisPoint[],
  axis: "x" | "y",
  boundary: number,
  isUpper: boolean,
): GisPoint[] {
  const isInside = (point: GisPoint): boolean => {
    return isUpper ? point[axis] <= boundary : point[axis] >= boundary;
  };
  const cross = (first: GisPoint, second: GisPoint): GisPoint => {
    const span = second[axis] - first[axis];
    const ratio = span === 0 ? 0 : (boundary - first[axis]) / span;
    return {
      x: axis === "x" ? boundary : first.x + (second.x - first.x) * ratio,
      y: axis === "y" ? boundary : first.y + (second.y - first.y) * ratio,
    };
  };
  return polygon.flatMap((current, index) => {
    const previous = polygon[(index + polygon.length - 1) % polygon.length];
    const currentInside = isInside(current);
    const previousInside = isInside(previous);
    if (currentInside && previousInside) {
      return [current];
    }
    if (currentInside) {
      return [cross(previous, current), current];
    }
    return previousInside ? [cross(previous, current)] : [];
  });
}

function _clipToInterval(
  polygon: readonly GisPoint[],
  axis: "x" | "y",
  minimum: number,
  maximum: number,
): GisPoint[] {
  const aboveMin = _clipHalfPlane(polygon, axis, minimum, false);
  return _clipHalfPlane(aboveMin, axis, maximum, true);
}

function _getSegmentQuad(segment: Readonly<GisStrokedSegment>): GisPoint[] {
  const { x1, y1, x2, y2, halfStroke } = segment;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.hypot(dx, dy);
  if (length === 0) {
    return [];
  }
  const normalX = (-dy / length) * halfStroke;
  const normalY = (dx / length) * halfStroke;
  return [
    { x: x1 + normalX, y: y1 + normalY },
    { x: x2 + normalX, y: y2 + normalY },
    { x: x2 - normalX, y: y2 - normalY },
    { x: x1 - normalX, y: y1 - normalY },
  ];
}

function _clipCircleToBand(
  circle: Readonly<GisCircleObstacle>,
  band: Readonly<StockSlotLineBox>,
): StockObstacleBox[] {
  const { cx, cy, radius } = circle;
  const boxes: StockObstacleBox[] = [];
  if (cy + radius > band.yMin && cy - radius < band.yMax) {
    const nearestY = Math.max(band.yMin, Math.min(cy, band.yMax));
    const dy = Math.abs(cy - nearestY);
    const dx = dy < radius ? Math.sqrt(radius * radius - dy * dy) : 0;
    boxes.push({
      xMin: cx - dx,
      xMax: cx + dx,
      yMin: Math.max(cy - radius, band.yMin),
      yMax: Math.min(cy + radius, band.yMax),
    });
  }
  if (cx + radius > band.xMin && cx - radius < band.xMax) {
    const nearestX = Math.max(band.xMin, Math.min(cx, band.xMax));
    const dx = Math.abs(cx - nearestX);
    const dy = dx < radius ? Math.sqrt(radius * radius - dx * dx) : 0;
    boxes.push({
      xMin: Math.max(cx - radius, band.xMin),
      xMax: Math.min(cx + radius, band.xMax),
      yMin: cy - dy,
      yMax: cy + dy,
    });
  }
  return boxes;
}

/** Clips stroked segments and circles along both axes against line bands. */
export function getClippedGisObstacles(
  obstacles: Readonly<GisPoseObstacles>,
  bands: readonly StockSlotLineBox[],
): StockObstacleBox[] {
  const segmentBoxes = obstacles.segments.flatMap((segment) => {
    const quad = _getSegmentQuad(segment);
    if (quad.length === 0) {
      return [];
    }
    return bands.flatMap((band) => {
      const horiz = _getBoxFromPoints(
        _clipToInterval(quad, "y", band.yMin, band.yMax),
      );
      const vert = _getBoxFromPoints(
        _clipToInterval(quad, "x", band.xMin, band.xMax),
      );
      return [...(horiz ? [horiz] : []), ...(vert ? [vert] : [])];
    });
  });
  const circleBoxes = obstacles.circles.flatMap((circle) => {
    return bands.flatMap((band) => {
      return _clipCircleToBand(circle, band);
    });
  });
  return [...obstacles.boxes, ...segmentBoxes, ...circleBoxes];
}
