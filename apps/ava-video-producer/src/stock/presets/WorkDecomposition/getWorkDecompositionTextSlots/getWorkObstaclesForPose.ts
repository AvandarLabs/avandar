import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { getWorkPartitionFromInput } from "../getWorkPartitionFromInput";
import type {
  WorkFramePose,
  WorkThemeMetrics,
} from "../WorkDecompositionTextGeometry";

type PartitionPiece = ReturnType<typeof getWorkPartitionFromInput>[number];
type Point2D = { x: number; y: number };

const STROKE_HALF = 0.5;
const MITER_LIMIT = 4;

const BRACKET_BOXES: readonly StockObstacleBox[] = [
  { xMin: 65.5, xMax: 66.5, yMin: 205.5, yMax: 222 },
  { xMin: 65.5, xMax: 614.5, yMin: 205.5, yMax: 206.5 },
  { xMin: 613.5, xMax: 614.5, yMin: 205.5, yMax: 222 },
  { xMin: 65.5, xMax: 66.5, yMin: 508, yMax: 524.5 },
  { xMin: 65.5, xMax: 614.5, yMin: 523.5, yMax: 524.5 },
  { xMin: 613.5, xMax: 614.5, yMin: 508, yMax: 524.5 },
];

const ORIGINAL_SLAB_BOX: StockObstacleBox = {
  xMin: 89.5,
  xMax: 590.5,
  yMin: 229.5,
  yMax: 500.5,
};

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

function _getSegmentCorners(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): Point2D[] {
  const deltaX = x2 - x1;
  const deltaY = y2 - y1;
  const length = Math.hypot(deltaX, deltaY);
  if (length === 0) {
    return [];
  }
  const normalX = (-deltaY / length) * STROKE_HALF;
  const normalY = (deltaX / length) * STROKE_HALF;
  return [
    { x: x1 + normalX, y: y1 + normalY },
    { x: x2 + normalX, y: y2 + normalY },
    { x: x2 - normalX, y: y2 - normalY },
    { x: x1 - normalX, y: y1 - normalY },
  ];
}

function _getClippedSegmentBox(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  bandRange: Readonly<{ yMin: number; yMax: number }> | undefined,
): StockObstacleBox[] {
  const corners = _getSegmentCorners(x1, y1, x2, y2);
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
  const vertices = overlapsY
    ? _clipPolygonToYBound(
        _clipPolygonToYBound(corners, bandRange.yMin, true),
        bandRange.yMax,
        false,
      )
    : corners;
  if (vertices.length === 0) {
    return [];
  }
  const xs = vertices.map((vertex) => {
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

function _getBendMiterPadding(
  centerX: number,
  centerY: number,
  bendY: number,
): number {
  const deltaX = 624 - centerX;
  const deltaY = bendY - centerY;
  const length = Math.hypot(deltaX, deltaY);
  if (length === 0) {
    return STROKE_HALF;
  }
  const sinHalf = Math.sqrt(Math.max(0.01, (1 + deltaX / length) / 2));
  const miterFactor = 1 / sinHalf;
  return miterFactor <= MITER_LIMIT ? STROKE_HALF * miterFactor : STROKE_HALF;
}

function _getPieceAndLeaderBoxes(
  pieces: readonly PartitionPiece[],
  pose: Readonly<WorkFramePose>,
  metrics: Readonly<WorkThemeMetrics>,
  bandRange: Readonly<{ yMin: number; yMax: number }> | undefined,
): StockObstacleBox[] {
  if (!pose.piecesVisible) {
    return [];
  }
  const pieceStrokeHalf = metrics.pieceStrokeHalf * pose.separation;
  return pieces.flatMap((piece, index) => {
    const pieceX = piece.x + piece.shiftX * pose.separation;
    const pieceY = piece.y + piece.shiftY * pose.separation;
    const pieceBox: StockObstacleBox = {
      xMin: pieceX - pieceStrokeHalf,
      xMax: pieceX + piece.width + pieceStrokeHalf,
      yMin: pieceY - pieceStrokeHalf,
      yMax: pieceY + piece.height + pieceStrokeHalf,
    };
    if (pose.separation <= 0) {
      return [pieceBox];
    }
    const centerX = pieceX + piece.width / 2;
    const centerY = pieceY + piece.height / 2;
    const bendY = 222 + index * 56 - 5;
    const miterPad = _getBendMiterPadding(centerX, centerY, bendY);
    return [
      pieceBox,
      {
        xMin: centerX - 3,
        xMax: centerX + 3,
        yMin: centerY - 3,
        yMax: centerY + 3,
      },
      ..._getClippedSegmentBox(centerX, centerY, 624, bendY, bandRange),
      {
        xMin: 624 - miterPad,
        xMax: 646,
        yMin: bendY - miterPad,
        yMax: bendY + miterPad,
      },
    ];
  });
}

/** Collects bracket, slab, piece, dot, and leader obstacles at `pose`. */
export function getWorkObstaclesForPose(
  pieces: readonly PartitionPiece[],
  pose: Readonly<WorkFramePose>,
  metrics: Readonly<WorkThemeMetrics>,
  bands: readonly StockSlotLineBox[],
): StockObstacleBox[] {
  if (!pose.introVisible) {
    return [];
  }
  const bandRange =
    bands.length > 0
      ? {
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
        }
      : undefined;
  return [
    ...BRACKET_BOXES,
    ORIGINAL_SLAB_BOX,
    ..._getPieceAndLeaderBoxes(pieces, pose, metrics, bandRange),
  ];
}
