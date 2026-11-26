import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { Input } from "../UncertaintyUnfold.schema";
import type {
  UncertaintyAxisPositions,
  UncertaintyFramePose,
  UncertaintyThemeMetrics,
} from "../UncertaintyUnfoldTextGeometry";

type Point2D = { x: number; y: number };

type LineSegment = {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  strokeHalf: number;
};

const DEFAULT_STROKE_HALF = 0.5;

function _clipPolygonToYBound(
  polygon: readonly Point2D[],
  boundY: number,
  keepAbove: boolean,
): Point2D[] {
  if (polygon.length === 0) {
    return [];
  }
  const isInside = (point: Point2D) => {
    return keepAbove ? point.y >= boundY : point.y <= boundY;
  };
  return polygon.flatMap((current, index) => {
    const previous = polygon[(index + polygon.length - 1) % polygon.length];
    const previousInside = isInside(previous);
    const currentInside = isInside(current);
    if (previousInside === currentInside) {
      return currentInside ? [current] : [];
    }
    const ratio = (boundY - previous.y) / (current.y - previous.y);
    const crossing: Point2D = {
      x: previous.x + ratio * (current.x - previous.x),
      y: boundY,
    };
    return currentInside ? [crossing, current] : [crossing];
  });
}

function _getSegmentCorners(segment: Readonly<LineSegment>): Point2D[] {
  const deltaX = segment.x2 - segment.x1;
  const deltaY = segment.y2 - segment.y1;
  const length = Math.hypot(deltaX, deltaY);
  if (length === 0) {
    return [];
  }
  const normalX = (-deltaY / length) * segment.strokeHalf;
  const normalY = (deltaX / length) * segment.strokeHalf;
  return [
    { x: segment.x1 + normalX, y: segment.y1 + normalY },
    { x: segment.x2 + normalX, y: segment.y2 + normalY },
    { x: segment.x2 - normalX, y: segment.y2 - normalY },
    { x: segment.x1 - normalX, y: segment.y1 - normalY },
  ];
}

function _getSegmentObstacle(
  segment: Readonly<LineSegment>,
  bandRange: Readonly<{ yMin: number; yMax: number }> | undefined,
): StockObstacleBox[] {
  const corners = _getSegmentCorners(segment);
  if (corners.length === 0) {
    return [];
  }
  const ys = corners.map((corner) => {
    return corner.y;
  });
  const segYMin = Math.min(...ys);
  const segYMax = Math.max(...ys);
  const overlapsY =
    bandRange !== undefined &&
    bandRange.yMin < segYMax &&
    segYMin < bandRange.yMax;
  const activeVertices = overlapsY
    ? _clipPolygonToYBound(
        _clipPolygonToYBound(corners, bandRange.yMin, true),
        bandRange.yMax,
        false,
      )
    : corners;
  if (activeVertices.length === 0) {
    return [];
  }
  const xs = activeVertices.map((vertex) => {
    return vertex.x;
  });
  return [
    {
      xMin: Math.min(...xs),
      xMax: Math.max(...xs),
      yMin: segYMin,
      yMax: segYMax,
    },
  ];
}

function _getBandRange(
  bands: readonly StockSlotLineBox[],
): { yMin: number; yMax: number } | undefined {
  if (bands.length === 0) {
    return undefined;
  }
  return {
    yMin: Math.min(
      ...bands.map((band) => {
        return band.yMin;
      }),
    ),
    yMax: Math.max(
      ...bands.map((band) => {
        return band.yMax;
      }),
    ),
  };
}

function _getUnfoldObstacles(
  input: Readonly<Input>,
  positions: Readonly<UncertaintyAxisPositions>,
  pose: Readonly<UncertaintyFramePose>,
  bandRange: Readonly<{ yMin: number; yMax: number }> | undefined,
): StockObstacleBox[] {
  if (pose.unfold <= 0) {
    return [];
  }
  const valueLeaders = input.showValues
    ? [
        { x1: positions.lowerX, y1: 326, x2: 100, y2: 362 },
        { x1: positions.pointX, y1: 326, x2: 480, y2: 362 },
        { x1: positions.upperX, y1: 326, x2: 860, y2: 362 },
      ].flatMap((leader) => {
        return _getSegmentObstacle(
          { ...leader, strokeHalf: DEFAULT_STROKE_HALF },
          bandRange,
        );
      })
    : [];
  return [
    {
      xMin: pose.left - DEFAULT_STROKE_HALF,
      xMax: pose.right + DEFAULT_STROKE_HALF,
      yMin: 278 - DEFAULT_STROKE_HALF,
      yMax: 322 + DEFAULT_STROKE_HALF,
    },
    {
      xMin: pose.left - DEFAULT_STROKE_HALF,
      xMax: pose.left + DEFAULT_STROKE_HALF,
      yMin: 270,
      yMax: 330,
    },
    {
      xMin: pose.right - DEFAULT_STROKE_HALF,
      xMax: pose.right + DEFAULT_STROKE_HALF,
      yMin: 270,
      yMax: 330,
    },
    ...valueLeaders,
  ];
}

function _getReferenceObstacles(
  positions: Readonly<UncertaintyAxisPositions>,
  pose: Readonly<UncertaintyFramePose>,
  bladeHalf: number,
  bandRange: Readonly<{ yMin: number; yMax: number }> | undefined,
): StockObstacleBox[] {
  if (positions.referenceX === undefined || pose.referenceProgress <= 0) {
    return [];
  }
  return [
    {
      xMin: positions.referenceX - bladeHalf,
      xMax: positions.referenceX + bladeHalf,
      yMin: 200 + 64 * pose.referenceProgress,
      yMax: 256 + 80 * pose.referenceProgress,
    },
    ..._getSegmentObstacle(
      {
        x1: positions.referenceX,
        y1: 264,
        x2: 480,
        y2: 220,
        strokeHalf: DEFAULT_STROKE_HALF,
      },
      bandRange,
    ),
  ];
}

/** Collects ruler, interval, point, reference, and leader boxes at `pose`. */
export function getUncertaintyObstaclesForPose(
  input: Readonly<Input>,
  positions: Readonly<UncertaintyAxisPositions>,
  pose: Readonly<UncertaintyFramePose>,
  metrics: Readonly<UncertaintyThemeMetrics>,
  bands: readonly StockSlotLineBox[],
): StockObstacleBox[] {
  if (!pose.introVisible) {
    return [];
  }
  const bandRange = _getBandRange(bands);
  const axisHalf = metrics.axisStrokeHalf;
  return [
    { xMin: 100, xMax: 860, yMin: 300 - axisHalf, yMax: 300 + axisHalf },
    { xMin: 100 - axisHalf, xMax: 100 + axisHalf, yMin: 288, yMax: 312 },
    { xMin: 860 - axisHalf, xMax: 860 + axisHalf, yMin: 288, yMax: 312 },
    {
      xMin: positions.pointX - 7,
      xMax: positions.pointX + 7,
      yMin: 293,
      yMax: 307,
    },
    ..._getUnfoldObstacles(input, positions, pose, bandRange),
    ..._getReferenceObstacles(
      positions,
      pose,
      metrics.referenceBladeHalf,
      bandRange,
    ),
  ];
}
