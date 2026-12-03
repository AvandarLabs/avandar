import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  BOUNDARY_CARD_HEIGHT,
  BOUNDARY_HAND_RADIUS,
  BOUNDARY_UNIT_HALF_STROKE,
  createBoundaryBounds,
  doBoundaryIntervalsOverlap,
  type BoundaryBox,
  type BoundaryFramePose,
  type BoundaryThemeMetrics,
} from "../ProtectedWorkBoundaryTextGeometry";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ProtectedWorkBoundary.schema";

type BoundaryEdges = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

type ApplyObstaclesOptions = {
  slot: WrappedTextSlot;
  initial: Readonly<BoundaryEdges>;
  staticObstacles: readonly BoundaryBox[];
  timeline: readonly BoundaryFramePose[];
  input: Readonly<Input>;
  metrics: Readonly<BoundaryThemeMetrics>;
  requiresSlotsVisible: boolean;
  requiresDispositionVisible: boolean;
};

const ARM_SAMPLES = Array.from({ length: 13 }, (_unused, index) => {
  return index / 12;
});

/** Returns static worker head and body boxes expanded by theme strokes. */
export function getBoundaryWorkerFigureBoxes(
  metrics: Readonly<BoundaryThemeMetrics>,
): BoundaryBox[] {
  return [
    {
      xMin: 85 - 18 - metrics.defaultHalf,
      xMax: 85 + 18 + metrics.defaultHalf,
      yMin: 85 - 18 - metrics.defaultHalf,
      yMax: 85 + 18 + metrics.defaultHalf,
    },
    {
      xMin: 65 - metrics.emphasisHalf,
      xMax: 105 + metrics.emphasisHalf,
      yMin: 108 - metrics.emphasisHalf,
      yMax: 155,
    },
  ];
}

function _getArmBoxesForPose(
  pose: Readonly<BoundaryFramePose>,
  emphasisHalf: number,
): BoundaryBox[] {
  const controlX = pose.requestX - 25;
  const endY = pose.requestY + 12;
  const denomX = 105 - 2 * controlX + pose.requestX;
  const denomY = 120 - 130 + endY;
  const extremumX =
    denomX !== 0 ? Math.min(1, Math.max(0, (105 - controlX) / denomX)) : 0;
  const extremumY =
    denomY !== 0 ? Math.min(1, Math.max(0, (120 - 65) / denomY)) : 0;
  const samples = [...ARM_SAMPLES, extremumX, extremumY].sort(
    (first, second) => {
      return first - second;
    },
  );
  const points = samples.map((step) => {
    const rest = 1 - step;
    return {
      x:
        rest * rest * 105 +
        2 * rest * step * controlX +
        step * step * pose.requestX,
      y: rest * rest * 120 + 2 * rest * step * 65 + step * step * endY,
    };
  });
  return points.slice(1).map((endPoint, index) => {
    const startPoint = points[index];
    return {
      xMin: Math.min(startPoint.x, endPoint.x) - emphasisHalf,
      xMax: Math.max(startPoint.x, endPoint.x) + emphasisHalf,
      yMin: Math.min(startPoint.y, endPoint.y) - emphasisHalf,
      yMax: Math.max(startPoint.y, endPoint.y) + emphasisHalf,
    };
  });
}

function _getRescheduleLinkBoxes(
  pose: Readonly<BoundaryFramePose>,
): BoundaryBox[] {
  const centerX = pose.requestX + pose.requestWidth / 2;
  const cardBottom = pose.requestY + BOUNDARY_CARD_HEIGHT;
  return [
    {
      xMin: centerX - BOUNDARY_UNIT_HALF_STROKE,
      xMax: centerX + BOUNDARY_UNIT_HALF_STROKE,
      yMin: Math.min(cardBottom, 518) - BOUNDARY_UNIT_HALF_STROKE,
      yMax: Math.max(cardBottom, 518) + BOUNDARY_UNIT_HALF_STROKE,
    },
    {
      xMin: Math.min(50, centerX) - BOUNDARY_UNIT_HALF_STROKE,
      xMax: Math.max(50, centerX) + BOUNDARY_UNIT_HALF_STROKE,
      yMin: 518 - BOUNDARY_UNIT_HALF_STROKE,
      yMax: 518 + BOUNDARY_UNIT_HALF_STROKE,
    },
    {
      xMin: 50 - BOUNDARY_UNIT_HALF_STROKE,
      xMax: 50 + BOUNDARY_UNIT_HALF_STROKE,
      yMin: 518 - BOUNDARY_UNIT_HALF_STROKE,
      yMax: 522,
    },
  ];
}

function _applyOneObstacle(
  edges: BoundaryEdges,
  band: Readonly<BoundaryBox>,
  obstacle: Readonly<BoundaryBox>,
): BoundaryEdges {
  const overlapX = doBoundaryIntervalsOverlap(
    band.xMin,
    band.xMax,
    obstacle.xMin,
    obstacle.xMax,
  );
  const overlapY = doBoundaryIntervalsOverlap(
    band.yMin,
    band.yMax,
    obstacle.yMin,
    obstacle.yMax,
  );
  if (overlapX && overlapY) {
    return obstacle.yMin <= band.yMin
      ? { ...edges, top: Math.max(edges.top, obstacle.yMax) }
      : { ...edges, bottom: Math.min(edges.bottom, obstacle.yMin) };
  }
  if (overlapX) {
    return obstacle.yMax <= band.yMin
      ? { ...edges, top: Math.max(edges.top, obstacle.yMax) }
      : { ...edges, bottom: Math.min(edges.bottom, obstacle.yMin) };
  }
  if (overlapY) {
    return obstacle.xMax <= band.xMin
      ? { ...edges, left: Math.max(edges.left, obstacle.xMax) }
      : { ...edges, right: Math.min(edges.right, obstacle.xMin) };
  }
  return edges;
}

function _getDynamicObstaclesForPose(
  pose: Readonly<BoundaryFramePose>,
  input: Readonly<Input>,
  metrics: Readonly<BoundaryThemeMetrics>,
): BoundaryBox[] {
  const requestObstacles: BoundaryBox[] = pose.requestVisible
    ? [
        {
          xMin: pose.requestX - BOUNDARY_UNIT_HALF_STROKE,
          xMax: pose.requestX + pose.requestWidth + BOUNDARY_UNIT_HALF_STROKE,
          yMin: pose.requestY - BOUNDARY_UNIT_HALF_STROKE,
          yMax:
            pose.requestY + BOUNDARY_CARD_HEIGHT + BOUNDARY_UNIT_HALF_STROKE,
        },
        {
          xMin: pose.requestX - BOUNDARY_HAND_RADIUS,
          xMax: pose.requestX + BOUNDARY_HAND_RADIUS,
          yMin: pose.requestY + 12 - BOUNDARY_HAND_RADIUS,
          yMax: pose.requestY + 12 + BOUNDARY_HAND_RADIUS,
        },
        ..._getArmBoxesForPose(pose, metrics.emphasisHalf),
      ]
    : [];
  const linkObstacles: BoundaryBox[] =
    pose.dispositionVisible && input.request.placement === "reschedule"
      ? _getRescheduleLinkBoxes(pose)
      : [];
  return [...requestObstacles, ...linkObstacles];
}

/**
 * Tightens a slot's available bounds against static figures and every
 * coexisting moving card, worker arm, hand marker, and disposition connector.
 */
export function getBoundaryObstacleClearedBounds(
  options: Readonly<ApplyObstaclesOptions>,
): StockTextRectangle {
  const {
    slot,
    initial,
    staticObstacles,
    timeline,
    input,
    metrics,
    requiresSlotsVisible,
    requiresDispositionVisible,
  } = options;
  const bands = getStockSlotLineBounds(slot);
  if (bands.length === 0) {
    return createBoundaryBounds(initial);
  }
  const afterStatic = bands.reduce<BoundaryEdges>(
    (current, band) => {
      return staticObstacles.reduce((nextEdges, obstacle) => {
        return _applyOneObstacle(nextEdges, band, obstacle);
      }, current);
    },
    { ...initial },
  );
  const finalEdges = timeline.reduce<BoundaryEdges>((current, pose) => {
    if (
      (requiresSlotsVisible && !pose.slotsVisible) ||
      (requiresDispositionVisible && !pose.dispositionVisible)
    ) {
      return current;
    }
    const obstacles = _getDynamicObstaclesForPose(pose, input, metrics);
    if (obstacles.length === 0) {
      return current;
    }
    return bands.reduce((updated, band) => {
      return obstacles.reduce((nextEdges, obstacle) => {
        return _applyOneObstacle(nextEdges, band, obstacle);
      }, updated);
    }, current);
  }, afterStatic);
  return createBoundaryBounds(finalEdges);
}
