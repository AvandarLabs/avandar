import { prop } from "@avandar/utils";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  createReadinessBounds,
  createReadinessNeighbor,
  doReadinessIntervalsOverlap,
  getReadinessSlotDiagnostic,
  getReadinessVerticalBands,
  READINESS_ITEM,
  READINESS_RESULT_HEIGHT,
  READINESS_RESULT_WIDTH,
  type ReadinessFramePose,
  type ReadinessLineBand,
  type ReadinessThemeMetrics,
} from "../ReadinessLatchTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ReadinessLatch.schema";

type BoxEdges = { left: number; top: number; right: number; bottom: number };

function _getResultInteriorBounds(
  slot: WrappedTextSlot,
  startCenterX: number,
  startCenterY: number,
  metrics: Readonly<ReadinessThemeMetrics>,
): StockTextRectangle {
  const { defaultHalf, cellRadius } = metrics;
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: READINESS_RESULT_WIDTH,
    height: READINESS_RESULT_HEIGHT,
    radius: cellRadius,
    stroke: defaultHalf,
    top: startCenterY - 32,
  });
  const hitsDot = getReadinessVerticalBands(slot).some((band) => {
    return doReadinessIntervalsOverlap(
      band.yMin,
      band.yMax,
      startCenterY - 8,
      startCenterY + 8,
    );
  });
  const boxLeft = startCenterX - 124 + defaultHalf + inset;
  return createReadinessBounds({
    left: hitsDot ? Math.max(boxLeft, startCenterX - 100) : boxLeft,
    top: startCenterY - 32 + defaultHalf,
    right: startCenterX + 124 - defaultHalf - inset,
    bottom: startCenterY + 32 - defaultHalf,
  });
}

function _clampHorizontalGateAtFrame(
  edges: BoxEdges,
  band: ReadinessLineBand,
  pose: ReadinessFramePose,
  dx: number,
  gateHalf: number,
): BoxEdges {
  const halfGap = pose.gateOpening * 40;
  // Add the 4 px hinge circle radius to the upper gate arm bottom edge.
  const beforeBottom = 500 - halfGap + 4;
  const afterTop = 500 + halfGap;
  const globalMinX = band.xMin + dx;
  const globalMaxX = band.xMax + dx;
  const hitsGateX = doReadinessIntervalsOverlap(
    globalMinX,
    globalMaxX,
    650 - Math.max(gateHalf, 4),
    650 + Math.max(gateHalf, 4),
  );
  if (!hitsGateX) {
    return edges;
  }
  const hitsBefore = band.yMin < beforeBottom;
  const hitsAfter = band.yMax > afterTop;
  return {
    ...edges,
    top: hitsBefore ? Math.max(edges.top, beforeBottom) : edges.top,
    bottom: hitsAfter ? Math.min(edges.bottom, afterTop) : edges.bottom,
  };
}

function _clampVerticalGateAtFrame(
  edges: BoxEdges,
  band: ReadinessLineBand,
  pose: ReadinessFramePose,
  dy: number,
  gateHalf: number,
): BoxEdges {
  const halfGap = pose.gateOpening * 132;
  // Add the 4 px hinge circle radius to the left gate arm right edge.
  const beforeRight = 150 - halfGap + 4;
  const afterLeft = 150 + halfGap;
  const globalMinY = band.yMin + dy;
  const globalMaxY = band.yMax + dy;
  const hitsGateY = doReadinessIntervalsOverlap(
    globalMinY,
    globalMaxY,
    400 - Math.max(gateHalf, 4),
    400 + Math.max(gateHalf, 4),
  );
  if (!hitsGateY) {
    return edges;
  }
  return {
    ...edges,
    left:
      band.xMin < beforeRight ? Math.max(edges.left, beforeRight) : edges.left,
    right:
      band.xMax > afterLeft ? Math.min(edges.right, afterLeft) : edges.right,
  };
}

function _getAnimatedResultBounds(
  slot: WrappedTextSlot,
  horizontal: boolean,
  startCenterX: number,
  startCenterY: number,
  poses: readonly ReadinessFramePose[],
  metrics: Readonly<ReadinessThemeMetrics>,
): StockTextRectangle {
  const interior = _getResultInteriorBounds(
    slot,
    startCenterX,
    startCenterY,
    metrics,
  );
  const bands = getReadinessVerticalBands(slot);
  const initial: BoxEdges = {
    left: interior.x,
    top: interior.y,
    right: interior.x + interior.width,
    bottom: interior.y + interior.height,
  };
  const finalEdges = poses.reduce((edges, pose) => {
    if (!pose.resultVisible) {
      return edges;
    }
    const dx = pose.centerX - startCenterX;
    const dy = pose.centerY - startCenterY;
    const canvasClamped: BoxEdges = {
      left: Math.max(edges.left, -dx),
      top: Math.max(edges.top, -dy),
      right: Math.min(edges.right, STOCK_TEXT_CANVAS.width - dx),
      bottom: Math.min(edges.bottom, STOCK_TEXT_CANVAS.height - dy),
    };
    if (!pose.gateVisible) {
      return canvasClamped;
    }
    return bands.reduce((current, band) => {
      return horizontal
        ? _clampHorizontalGateAtFrame(current, band, pose, dx, metrics.gateHalf)
        : _clampVerticalGateAtFrame(current, band, pose, dy, metrics.gateHalf);
    }, canvasClamped);
  }, initial);
  return getIntersectedStockBounds(interior, createReadinessBounds(finalEdges));
}

/**
 * Declares the shared-action result box slot with interior rounded-corner,
 * dot, canvas, and animated gate-passage bounds.
 */
export function getReadinessResultSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  poses: readonly ReadinessFramePose[],
  metrics: Readonly<ReadinessThemeMetrics>,
): WrappedTextSlot {
  const horizontal = input.orientation === "horizontal";
  const allReady = input.participants.every(prop("ready"));
  const startCenterX = horizontal ? 500 : 150;
  const startCenterY = horizontal ? 500 : 350;
  const base = getStockLabelSlot(
    theme,
    READINESS_ITEM,
    ["sharedAction"],
    input.sharedAction,
    startCenterX - 88,
    startCenterY - 16,
    204,
    12,
    3,
  );
  return {
    ...base,
    availableBounds: _getAnimatedResultBounds(
      base,
      horizontal,
      startCenterX,
      startCenterY,
      poses,
      metrics,
    ),
    ...getReadinessSlotDiagnostic({
      theme,
      boxNeighbor: createReadinessNeighbor("result.box", "sketch.box"),
      shapeNeighbor: createReadinessNeighbor("gate.passage", "sketch.shape"),
      motionKinds: allReady ? ["travel"] : undefined,
      motionNeighbor: allReady
        ? createReadinessNeighbor("result.release", "motion.travel.easing")
        : undefined,
    }),
  };
}
