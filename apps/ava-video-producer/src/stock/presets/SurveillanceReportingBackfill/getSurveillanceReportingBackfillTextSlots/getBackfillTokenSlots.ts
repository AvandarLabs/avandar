import { prop } from "@avandar/utils";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  BACKFILL_UNIT_HALF_STROKE,
  SURVEILLANCE_BACKFILL_ITEM,
  createBackfillNeighbor,
  getBackfillSlotDiagnostic,
  type BackfillFramePose,
  type BackfillMotionKind,
  type BackfillSlotDiagnostic,
  type BackfillThemeMetrics,
  type BackfillTokenPose,
} from "../SurveillanceReportingBackfillTextGeometry";
import {
  clearBackfillObstacleBands,
  doesBackfillMotionStrictlyTighten,
} from "./clearBackfillObstacleBands";
import { getBackfillTokenObstaclesForIndex } from "./getBackfillObstacles";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";

type TokenSlotBuildOptions = {
  theme: ResolvedVideoTheme;
  timeline: readonly BackfillFramePose[];
  metrics: Readonly<BackfillThemeMetrics>;
  foregroundRecordBoxes: readonly StockObstacleBox[];
};

function _getShiftedCanvasBounds(
  timeline: readonly BackfillFramePose[],
  orderedIndex: number,
  initial: Readonly<StockTextRectangle>,
  includeMovingPoses: boolean,
): StockTextRectangle {
  return timeline.reduce<StockTextRectangle>((current, pose) => {
    const token = pose.tokens[orderedIndex];
    const isMoving =
      token.firstSnapshot === 1 && Math.abs(token.progress) > 1e-9;
    if (!includeMovingPoses && isMoving) {
      return current;
    }
    const deltaX = token.x - token.finalX;
    const deltaY = token.y - token.finalY;
    return getIntersectedStockBounds(current, {
      x: STOCK_TEXT_CANVAS.x - deltaX,
      y: STOCK_TEXT_CANVAS.y - deltaY,
      width: STOCK_TEXT_CANVAS.width,
      height: STOCK_TEXT_CANVAS.height,
    });
  }, initial);
}

function _getTokenInnerBox(
  baseSlot: Readonly<WrappedTextSlot>,
  finalX: number,
  finalY: number,
  metrics: Readonly<BackfillThemeMetrics>,
): StockTextRectangle {
  const half = BACKFILL_UNIT_HALF_STROKE;
  const inset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: 26,
    height: 16,
    radius: metrics.tokenRadius,
    stroke: half,
    top: finalY - 12,
  });
  return {
    x: finalX - 13 + half + inset,
    y: finalY - 12 + half,
    width: Math.max(0.01, 26 - (half + inset) * 2),
    height: Math.max(0.01, 16 - half * 2),
  };
}

function _createTokenDiagnostic(
  theme: ResolvedVideoTheme,
  slot: Readonly<WrappedTextSlot>,
  recordIndex: number,
  withoutTravel: Readonly<StockTextRectangle>,
  allRect: Readonly<StockTextRectangle>,
): BackfillSlotDiagnostic | undefined {
  if (slot.text.trim().length === 0) {
    return undefined;
  }
  const motionKinds: BackfillMotionKind[] = doesBackfillMotionStrictlyTighten(
    withoutTravel,
    allRect,
  )
    ? ["travel"]
    : [];
  return getBackfillSlotDiagnostic({
    theme,
    boxNeighbor: createBackfillNeighbor(
      `tokens.${recordIndex}.box`,
      "sketch.box",
    ),
    motionKinds,
    motionNeighbor:
      motionKinds.length > 0
        ? createBackfillNeighbor(slot.slotId, "motion.travel.easing")
        : undefined,
  });
}

function _createBaseTokenSlot(
  theme: ResolvedVideoTheme,
  token: Readonly<BackfillTokenPose>,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      theme,
      SURVEILLANCE_BACKFILL_ITEM,
      ["records", token.recordIndex, "id"],
      String(token.recordIndex + 1),
      token.finalX - 9,
      token.finalY,
      20,
      12,
      1,
    ),
    slotId: `tokens.${token.recordIndex}.key`,
  };
}

function _getTokenClearedBounds(
  options: Readonly<TokenSlotBuildOptions>,
  baseSlot: Readonly<WrappedTextSlot>,
  token: Readonly<BackfillTokenPose>,
  orderedIndex: number,
): { withoutTravel: StockTextRectangle; allRect: StockTextRectangle } {
  const { timeline, metrics, foregroundRecordBoxes } = options;
  const innerBox = _getTokenInnerBox(
    baseSlot,
    token.finalX,
    token.finalY,
    metrics,
  );
  const staticBase = _getShiftedCanvasBounds(
    timeline,
    orderedIndex,
    innerBox,
    false,
  );
  const poseBase = _getShiftedCanvasBounds(
    timeline,
    orderedIndex,
    innerBox,
    true,
  );
  const bands = getStockSlotLineBounds(baseSlot);
  const obstacles = getBackfillTokenObstaclesForIndex(
    timeline,
    orderedIndex,
    foregroundRecordBoxes,
  );
  const allRect = clearBackfillObstacleBands(bands, poseBase, obstacles);
  const withoutTravel = clearBackfillObstacleBands(
    bands,
    staticBase,
    obstacles.filter((obstacle) => {
      return obstacle.motions.length === 0;
    }),
  );
  return { withoutTravel, allRect };
}

function _createTokenSlot(
  options: Readonly<TokenSlotBuildOptions>,
  token: Readonly<BackfillTokenPose>,
  orderedIndex: number,
): WrappedTextSlot {
  const baseSlot = _createBaseTokenSlot(options.theme, token);
  const { withoutTravel, allRect } = _getTokenClearedBounds(
    options,
    baseSlot,
    token,
    orderedIndex,
  );
  const diagnostic = _createTokenDiagnostic(
    options.theme,
    baseSlot,
    token.recordIndex,
    withoutTravel,
    allRect,
  );
  return {
    ...baseSlot,
    availableBounds: getIntersectedStockBounds(allRect, allRect),
    ...(diagnostic ?? {}),
  };
}

/**
 * Declares checked moving receipt-token key slots for
 * `surveillance-reporting-backfill`, ordered by authored record index.
 */
export function getBackfillTokenSlots(
  options: Readonly<TokenSlotBuildOptions>,
): WrappedTextSlot[] {
  const firstPose = options.timeline[0];
  if (!firstPose) {
    return [];
  }
  return firstPose.tokens
    .map((token, orderedIndex) => {
      return {
        recordIndex: token.recordIndex,
        slot: _createTokenSlot(options, token, orderedIndex),
      };
    })
    .sort((first, second) => {
      return first.recordIndex - second.recordIndex;
    })
    .map(prop("slot"));
}
