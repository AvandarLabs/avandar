import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  getMotionEasingProgressFromTheme,
  getMotionRampEndFrameFromTheme,
} from "../../../primitives/getMotionEasingProgressFromTheme";
import {
  getSpliceVerticalBands,
  SEPARATE_CUE,
  SEPARATE_FRAMES,
  SPLICE_INSERT_START_Y,
  SPLICE_ROW_Y,
  SPLICE_STEP_HEIGHT,
  SPLICE_STEP_WIDTH,
  type SpliceThemeMetrics,
} from "../PipelineStepSpliceTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";

const INSERT_CUE = 62;
const INSERT_FRAMES = 36;
const STEP_PITCH = 170;
const HALF_GAP_SHIFT = 85;

type SamplePose = {
  separation: number;
  insertY: number;
};

type VerticalBand = { yMin: number; yMax: number };

function _sampleOverlapFrames(theme: ResolvedVideoTheme): SamplePose[] {
  const separateEnd = getMotionRampEndFrameFromTheme({
    theme,
    startFrame: SEPARATE_CUE,
    authoredFrames: SEPARATE_FRAMES,
  });
  if (separateEnd <= INSERT_CUE) {
    return [];
  }
  const count = separateEnd - INSERT_CUE + 1;
  return Array.from({ length: count }, (_unused, offset) => {
    const frame = INSERT_CUE + offset;
    const separation = getMotionEasingProgressFromTheme({
      theme,
      kind: "travel",
      frame,
      startFrame: SEPARATE_CUE,
      authoredFrames: SEPARATE_FRAMES,
    });
    const insertion = getMotionEasingProgressFromTheme({
      theme,
      kind: "travel",
      frame,
      startFrame: INSERT_CUE,
      authoredFrames: INSERT_FRAMES,
    });
    return {
      separation,
      insertY:
        SPLICE_INSERT_START_Y +
        insertion * (SPLICE_ROW_Y - SPLICE_INSERT_START_Y),
    };
  });
}

function _clampForOccluder(
  bounds: StockTextRectangle,
  bands: readonly VerticalBand[],
  occluderTop: number,
  occluderBottom: number,
  occluderLeft: number,
): StockTextRectangle {
  const hitsVertically = bands.some((band) => {
    return band.yMax > occluderTop && band.yMin < occluderBottom;
  });
  if (!hitsVertically) {
    return bounds;
  }
  return getIntersectedStockBounds(bounds, {
    x: bounds.x,
    y: bounds.y,
    width: Math.max(0.01, occluderLeft - bounds.x),
    height: bounds.height,
  });
}

function _clampStepForPose(
  bounds: StockTextRectangle,
  bands: readonly VerticalBand[],
  pose: SamplePose,
  role: "left-neighbor" | "inserted",
  metrics: SpliceThemeMetrics,
): StockTextRectangle {
  const insertBottom = pose.insertY + SPLICE_STEP_HEIGHT + metrics.defaultHalf;
  if (insertBottom <= SPLICE_ROW_Y - metrics.hairlineHalf) {
    return bounds;
  }
  const relativeShift = HALF_GAP_SHIFT * (1 - pose.separation);
  if (role === "left-neighbor") {
    const occluderLeft = STEP_PITCH - relativeShift - metrics.defaultHalf;
    if (occluderLeft >= SPLICE_STEP_WIDTH + metrics.hairlineHalf) {
      return bounds;
    }
    return _clampForOccluder(
      bounds,
      bands,
      pose.insertY - metrics.defaultHalf - SPLICE_ROW_Y,
      insertBottom - SPLICE_ROW_Y,
      occluderLeft,
    );
  }
  const rightOccluderLeft = STEP_PITCH - relativeShift - metrics.hairlineHalf;
  if (rightOccluderLeft >= SPLICE_STEP_WIDTH + metrics.defaultHalf) {
    return bounds;
  }
  return _clampForOccluder(
    bounds,
    bands,
    SPLICE_ROW_Y - metrics.hairlineHalf - pose.insertY,
    SPLICE_ROW_Y + SPLICE_STEP_HEIGHT + metrics.hairlineHalf - pose.insertY,
    rightOccluderLeft,
  );
}

/**
 * Intersects a step card's local bounds with mid-drop occlusion from the
 * descending inserted card or separating right neighbor across overlap frames.
 */
export function getSpliceMidMotionBounds(
  slot: WrappedTextSlot,
  baseBounds: StockTextRectangle,
  role: "left-neighbor" | "inserted" | "other",
  theme: ResolvedVideoTheme,
  metrics: SpliceThemeMetrics,
): StockTextRectangle {
  if (role === "other") {
    return baseBounds;
  }
  const bands = getSpliceVerticalBands(slot);
  return _sampleOverlapFrames(theme).reduce<StockTextRectangle>(
    (currentBounds, pose) => {
      return _clampStepForPose(currentBounds, bands, pose, role, metrics);
    },
    baseBounds,
  );
}
