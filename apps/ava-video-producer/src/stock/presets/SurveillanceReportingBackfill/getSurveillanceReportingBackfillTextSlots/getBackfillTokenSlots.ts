import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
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
  type BackfillThemeMetrics,
  type BackfillTokenPose,
} from "../SurveillanceReportingBackfillTextGeometry";
import { getBackfillTokenObstaclesForIndex } from "./getBackfillObstacles";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";

type TokenSlotBuildOptions = {
  theme: ResolvedVideoTheme;
  timeline: readonly BackfillFramePose[];
  metrics: Readonly<BackfillThemeMetrics>;
};

function _getShiftedCanvasBounds(
  timeline: readonly BackfillFramePose[],
  orderedIndex: number,
  initial: Readonly<StockTextRectangle>,
): StockTextRectangle {
  return timeline.reduce<StockTextRectangle>((current, pose) => {
    const token = pose.tokens[orderedIndex];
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
  baseSlot: WrappedTextSlot,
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

function _buildTokenSlot(
  options: Readonly<TokenSlotBuildOptions>,
  token: Readonly<BackfillTokenPose>,
  orderedIndex: number,
): WrappedTextSlot {
  const { theme, timeline, metrics } = options;
  const baseSlot: WrappedTextSlot = {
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
  const container = _getShiftedCanvasBounds(
    timeline,
    orderedIndex,
    _getTokenInnerBox(baseSlot, token.finalX, token.finalY, metrics),
  );
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: {
        left: container.x,
        top: container.y,
        right: container.x + container.width,
        bottom: container.y + container.height,
      },
      obstacles: getBackfillTokenObstaclesForIndex(timeline, orderedIndex),
    }),
    ...getBackfillSlotDiagnostic({
      theme,
      boxNeighbor: createBackfillNeighbor(
        `tokens.${token.recordIndex}.box`,
        "sketch.box",
      ),
      motionKinds: ["travel"],
      motionNeighbor: createBackfillNeighbor(
        "tokens.motion",
        "motion.travel.easing",
      ),
    }),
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
        slot: _buildTokenSlot(options, token, orderedIndex),
      };
    })
    .sort((first, second) => {
      return first.recordIndex - second.recordIndex;
    })
    .map((entry) => {
      return entry.slot;
    });
}
