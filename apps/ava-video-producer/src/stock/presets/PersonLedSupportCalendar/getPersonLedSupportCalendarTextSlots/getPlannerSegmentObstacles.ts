import {
  getStrokeMiterJoinBox,
  getStrokeSegmentQuad,
  type StrokePoint,
} from "../../../primitives/getStrokeObstacleBoxes";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { PlannerCellBox } from "../PersonLedSupportCalendarTextGeometry";

type PlannerStrokedSegment = {
  start: StrokePoint;
  end: StrokePoint;
  halfStroke: number;
};

/** Static and diagonal-segment obstacles collected for one frame pose. */
export type PlannerPoseObstacles = {
  boxes: readonly StockObstacleBox[];
  segments: readonly PlannerStrokedSegment[];
};

function _clipPolygonHalfPlane(
  polygon: readonly StrokePoint[],
  isInside: (point: StrokePoint) => boolean,
  intersect: (firstPoint: StrokePoint, secondPoint: StrokePoint) => StrokePoint,
): StrokePoint[] {
  if (polygon.length === 0) {
    return [];
  }
  return polygon.flatMap((currentPoint, index) => {
    const previousPoint =
      polygon[(index + polygon.length - 1) % polygon.length];
    const isCurrentInside = isInside(currentPoint);
    const isPreviousInside = isInside(previousPoint);
    if (isCurrentInside && isPreviousInside) {
      return [currentPoint];
    }
    if (isCurrentInside) {
      return [intersect(previousPoint, currentPoint), currentPoint];
    }
    if (isPreviousInside) {
      return [intersect(previousPoint, currentPoint)];
    }
    return [];
  });
}

function _clipPolygonToInterval(
  polygon: readonly StrokePoint[],
  axis: "x" | "y",
  minimum: number,
  maximum: number,
): StrokePoint[] {
  const cross = (
    firstPoint: StrokePoint,
    secondPoint: StrokePoint,
    boundary: number,
  ): StrokePoint => {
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
  const aboveMin = _clipPolygonHalfPlane(
    polygon,
    (point) => {
      return point[axis] >= minimum;
    },
    (firstPoint, secondPoint) => {
      return cross(firstPoint, secondPoint, minimum);
    },
  );
  return _clipPolygonHalfPlane(
    aboveMin,
    (point) => {
      return point[axis] <= maximum;
    },
    (firstPoint, secondPoint) => {
      return cross(firstPoint, secondPoint, maximum);
    },
  );
}

function _getBoxFromPolygon(
  polygon: readonly StrokePoint[],
): StockObstacleBox | undefined {
  if (polygon.length === 0) {
    return undefined;
  }
  const xCoordinates = polygon.map((point) => {
    return point.x;
  });
  const yCoordinates = polygon.map((point) => {
    return point.y;
  });
  return {
    xMin: Math.min(...xCoordinates),
    xMax: Math.max(...xCoordinates),
    yMin: Math.min(...yCoordinates),
    yMax: Math.max(...yCoordinates),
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
  points: readonly StrokePoint[],
  halfStroke: number,
): PlannerPoseObstacles {
  const segments = points.slice(0, -1).map((startPoint, index) => {
    return { start: startPoint, end: points[index + 1], halfStroke };
  });
  const miterBoxes = points.slice(1, -1).flatMap((vertexPoint, index) => {
    const cornerBox = getStrokeMiterJoinBox({
      previousPoint: points[index],
      vertexPoint,
      nextPoint: points[index + 2],
      halfStroke,
      minimumLength: 0,
      minimumBisectorLength: 1e-12,
      minimumSinHalfAngle: 0,
    });
    return cornerBox ? [cornerBox] : [];
  });
  return { boxes: miterBoxes, segments };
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
    const quad = getStrokeSegmentQuad({
      startPoint: segment.start,
      endPoint: segment.end,
      halfStroke: segment.halfStroke,
      minimumLength: 0,
    });
    if (!quad) {
      return [];
    }
    return bands.flatMap((band) => {
      const horizontalBox = _getBoxFromPolygon(
        _clipPolygonToInterval(quad, "y", band.yMin, band.yMax),
      );
      const verticalBox = _getBoxFromPolygon(
        _clipPolygonToInterval(quad, "x", band.xMin, band.xMax),
      );
      return [
        ...(horizontalBox ? [horizontalBox] : []),
        ...(verticalBox ? [verticalBox] : []),
      ];
    });
  });
}
