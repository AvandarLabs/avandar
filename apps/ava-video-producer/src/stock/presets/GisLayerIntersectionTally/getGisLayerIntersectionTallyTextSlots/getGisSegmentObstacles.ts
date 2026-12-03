import { prop } from "@avandar/utils";
import {
  getStrokeMiterJoinBox,
  getStrokeSegmentQuad,
} from "../../../primitives/getStrokeObstacleBoxes";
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

function _getBoxFromPoints(
  points: readonly GisPoint[],
): StockObstacleBox | undefined {
  if (points.length === 0) {
    return undefined;
  }
  const xCoordinates = points.map(prop("x"));
  const yCoordinates = points.map(prop("y"));
  return {
    xMin: Math.min(...xCoordinates),
    xMax: Math.max(...xCoordinates),
    yMin: Math.min(...yCoordinates),
    yMax: Math.max(...yCoordinates),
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
  const cross = (firstPoint: GisPoint, secondPoint: GisPoint): GisPoint => {
    const span = secondPoint[axis] - firstPoint[axis];
    const ratio = span === 0 ? 0 : (boundary - firstPoint[axis]) / span;
    return {
      x:
        axis === "x"
          ? boundary
          : firstPoint.x + (secondPoint.x - firstPoint.x) * ratio,
      y:
        axis === "y"
          ? boundary
          : firstPoint.y + (secondPoint.y - firstPoint.y) * ratio,
    };
  };
  return polygon.flatMap((currentPoint, index) => {
    const previousPoint =
      polygon[(index + polygon.length - 1) % polygon.length];
    const isCurrentInside = isInside(currentPoint);
    const isPreviousInside = isInside(previousPoint);
    if (isCurrentInside && isPreviousInside) {
      return [currentPoint];
    }
    if (isCurrentInside) {
      return [cross(previousPoint, currentPoint), currentPoint];
    }
    return isPreviousInside ? [cross(previousPoint, currentPoint)] : [];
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

function _clipCircleToBand(
  circle: Readonly<GisCircleObstacle>,
  band: Readonly<StockSlotLineBox>,
): StockObstacleBox[] {
  const { cx: centerX, cy: centerY, radius } = circle;
  const overlapsY =
    centerY + radius > band.yMin && centerY - radius < band.yMax;
  const overlapsX =
    centerX + radius > band.xMin && centerX - radius < band.xMax;
  const nearestY = Math.max(band.yMin, Math.min(centerY, band.yMax));
  const nearestX = Math.max(band.xMin, Math.min(centerX, band.xMax));
  const deltaY = Math.abs(centerY - nearestY);
  const deltaX = Math.abs(centerX - nearestX);
  const spanX =
    deltaY < radius ? Math.sqrt(radius * radius - deltaY * deltaY) : 0;
  const spanY =
    deltaX < radius ? Math.sqrt(radius * radius - deltaX * deltaX) : 0;
  return [
    ...(overlapsY
      ? [
          {
            xMin: centerX - spanX,
            xMax: centerX + spanX,
            yMin: Math.max(centerY - radius, band.yMin),
            yMax: Math.min(centerY + radius, band.yMax),
          },
        ]
      : []),
    ...(overlapsX
      ? [
          {
            xMin: Math.max(centerX - radius, band.xMin),
            xMax: Math.min(centerX + radius, band.xMax),
            yMin: centerY - spanY,
            yMax: centerY + spanY,
          },
        ]
      : []),
  ];
}

/** Converts a closed stroked polygon into edge segments and join boxes. */
export function getGisClosedPolygonObstacles(
  vertices: readonly GisPoint[],
  halfStroke: number,
): Pick<GisPoseObstacles, "boxes" | "segments"> {
  const count = vertices.length;
  const segments: GisStrokedSegment[] = vertices.map((startPoint, index) => {
    const endPoint = vertices[(index + 1) % count];
    return {
      x1: startPoint.x,
      y1: startPoint.y,
      x2: endPoint.x,
      y2: endPoint.y,
      halfStroke,
    };
  });
  const boxes = vertices.flatMap((vertexPoint, index) => {
    const cornerBox = getStrokeMiterJoinBox({
      previousPoint: vertices[(index - 1 + count) % count],
      vertexPoint,
      nextPoint: vertices[(index + 1) % count],
      halfStroke,
      minimumLength: 0,
      minimumBisectorLength: 1e-12,
      minimumSinHalfAngle: 0,
    });
    return cornerBox ? [cornerBox] : [];
  });
  return { boxes, segments };
}

/** Shifts pose obstacle boxes, segments, and circles by `-deltaX, -deltaY`. */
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

/** Clips stroked segments and circles along both axes against line bands. */
export function getClippedGisObstacles(
  obstacles: Readonly<GisPoseObstacles>,
  bands: readonly StockSlotLineBox[],
): StockObstacleBox[] {
  const segmentBoxes = obstacles.segments.flatMap((segment) => {
    const quad = getStrokeSegmentQuad({
      startPoint: { x: segment.x1, y: segment.y1 },
      endPoint: { x: segment.x2, y: segment.y2 },
      halfStroke: segment.halfStroke,
      minimumLength: 0,
    });
    if (!quad) {
      return [];
    }
    return bands.flatMap((band) => {
      const horizontalBox = _getBoxFromPoints(
        _clipToInterval(quad, "y", band.yMin, band.yMax),
      );
      const verticalBox = _getBoxFromPoints(
        _clipToInterval(quad, "x", band.xMin, band.xMax),
      );
      return [
        ...(horizontalBox ? [horizontalBox] : []),
        ...(verticalBox ? [verticalBox] : []),
      ];
    });
  });
  const circleBoxes = obstacles.circles.flatMap((circle) => {
    return bands.flatMap((band) => {
      return _clipCircleToBand(circle, band);
    });
  });
  return [...obstacles.boxes, ...segmentBoxes, ...circleBoxes];
}
