import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  getStockSlotLineBounds,
  type StockSlotLineBox,
} from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockTextPaint,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  createStratifiedNeighbor,
  getStratifiedSlotDiagnostic,
  getStratifiedThemeMetrics,
  getStratifiedTimelineFromTheme,
} from "../StratifiedSpatialSampleTextGeometry";
import {
  getStratifiedBaseSlots,
  type StratifiedBaseSlotEntry,
  type StratifiedKeyBadge,
} from "./getStratifiedBaseSlots";
import { getStratifiedClearanceRelations } from "./getStratifiedClearanceRelations";
import {
  getStratifiedObstaclesForPose,
  type StratifiedOwnedObstacle,
} from "./getStratifiedObstaclesForPose";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../StratifiedSpatialSample.schema";

function _getSlotBands(slot: TextSlot): StockSlotLineBox[] {
  if (slot.policy === "single-line") {
    const paint = getStockTextPaint(slot);
    return paint ? [paint] : [];
  }
  return getStockSlotLineBounds(slot);
}

function _getStrokedCircleBounds(
  slot: TextSlot,
  badge: Readonly<StratifiedKeyBadge>,
): StockTextRectangle {
  const diameter = badge.radius * 2;
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: diameter,
    height: diameter,
    radius: badge.radius,
    stroke: badge.stroke,
    top: badge.cy - badge.radius,
  });
  return {
    x: badge.cx - badge.radius + badge.stroke + inset,
    y: badge.cy - badge.radius + badge.stroke,
    width: Math.max(0.01, diameter - badge.stroke * 2 - inset * 2),
    height: Math.max(0.01, diameter - badge.stroke * 2),
  };
}

function _finalizeEntry(
  theme: ResolvedVideoTheme,
  allObstacles: readonly StratifiedOwnedObstacle[],
  entry: Readonly<StratifiedBaseSlotEntry>,
): TextSlot {
  const relevantObstacles = allObstacles.filter((obstacle) => {
    return obstacle.ownerSlotId !== entry.slot.slotId;
  });
  const cleared = getBoundsClearedOfObstacles({
    bands: _getSlotBands(entry.slot),
    initial: {
      left: STOCK_TEXT_CANVAS.x,
      top: STOCK_TEXT_CANVAS.y,
      right: STOCK_TEXT_CANVAS.width,
      bottom: STOCK_TEXT_CANVAS.height,
    },
    obstacles: relevantObstacles,
  });
  const availableBounds = entry.badge
    ? getIntersectedStockBounds(
        cleared,
        _getStrokedCircleBounds(entry.slot, entry.badge),
      )
    : cleared;
  return {
    ...entry.slot,
    availableBounds,
    ...getStratifiedSlotDiagnostic({
      theme,
      shapeNeighbor: createStratifiedNeighbor(
        "strata.boundary",
        "sketch.shape",
      ),
      motionNeighbor: createStratifiedNeighbor(
        "sites.lift",
        "motion.travel.easing",
      ),
      questionRole: entry.isQuestionRole
        ? theme.semantic.text.graphic.question
        : undefined,
    }),
  };
}

function _clampClearedSlot(slot: TextSlot): TextSlot {
  return slot.availableBounds
    ? {
        ...slot,
        availableBounds: getIntersectedStockBounds(
          slot.availableBounds,
          slot.availableBounds,
        ),
      }
    : slot;
}

/**
 * Declares context, stratum, callout, site key, conditional site label,
 * summary, animated count, and unit slots for `stratified-spatial-sample`.
 */
export function getStratifiedSpatialSampleTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const metrics = getStratifiedThemeMetrics(theme);
  const allObstacles = getStratifiedTimelineFromTheme(input, theme).flatMap(
    (pose) => {
      return getStratifiedObstaclesForPose({ input, pose, metrics });
    },
  );
  const slots = getStratifiedBaseSlots(input, theme).map((entry) => {
    return _finalizeEntry(theme, allObstacles, entry);
  });
  return withStockTextClearance(
    slots,
    getStratifiedClearanceRelations(input),
  ).map(_clampClearedSlot);
}
