import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  createStormwaterNeighbor,
  getStormwaterSlotDiagnostic,
  getStormwaterThemeMetrics,
  getStormwaterTimelineFromTheme,
  getStormwaterVolumes,
  type StormwaterFramePose,
} from "../StormwaterStorageSpillTextGeometry";
import {
  getStormwaterBaseSlots,
  type StormwaterBaseSlotEntry,
  type StormwaterKeyBadge,
} from "./getStormwaterBaseSlots";
import { getStormwaterClearanceRelations } from "./getStormwaterClearanceRelations";
import { getStormwaterObstaclesForPose } from "./getStormwaterObstaclesForPose";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../StormwaterStorageSpill.schema";
import type { StormwaterOwnedObstacle } from "./getStormwaterFlowObstacleBoxes";

type FinalizeContext = {
  theme: ResolvedVideoTheme;
  allObstacles: readonly StormwaterOwnedObstacle[];
  balanceObstacles: readonly StormwaterOwnedObstacle[];
};

function _getCircleBounds(
  slot: WrappedTextSlot,
  badge: Readonly<StormwaterKeyBadge>,
): StockTextRectangle {
  const diameter = badge.radius * 2;
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: diameter,
    height: diameter,
    radius: badge.radius,
    stroke: 0,
    top: badge.cy - badge.radius,
  });
  return {
    x: badge.cx - badge.radius + inset,
    y: badge.cy - badge.radius,
    width: Math.max(0.01, diameter - inset * 2),
    height: diameter,
  };
}

function _finalizeEntry(
  context: Readonly<FinalizeContext>,
  entry: Readonly<StormwaterBaseSlotEntry>,
): WrappedTextSlot {
  const { theme, allObstacles, balanceObstacles } = context;
  const sourceObstacles = entry.isBalance ? balanceObstacles : allObstacles;
  const relevantObstacles = sourceObstacles.filter((obstacle) => {
    return obstacle.ownerSlotId !== entry.slot.slotId;
  });
  const cleared = getBoundsClearedOfObstacles({
    bands: getStockSlotLineBounds(entry.slot),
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
        _getCircleBounds(entry.slot, entry.badge),
      )
    : cleared;
  return {
    ...entry.slot,
    availableBounds,
    ...getStormwaterSlotDiagnostic({
      theme,
      shapeNeighbor: createStormwaterNeighbor("basin.wall", "sketch.shape"),
      motionNeighbor: createStormwaterNeighbor(
        "basin.flow",
        "motion.travel.easing",
      ),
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
 * Declares header, capacity, numbered key, destination, conditional balance,
 * and disclaimer text slots for `stormwater-storage-spill`.
 */
export function getStormwaterStorageSpillTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const volumes = getStormwaterVolumes(input);
  const metrics = getStormwaterThemeMetrics(theme);
  const timeline = getStormwaterTimelineFromTheme(input, theme);
  const mapPose = (pose: Readonly<StormwaterFramePose>) => {
    return getStormwaterObstaclesForPose({ input, volumes, pose, metrics });
  };
  const context: FinalizeContext = {
    theme,
    allObstacles: timeline.flatMap(mapPose),
    balanceObstacles: timeline
      .filter((pose) => {
        return pose.balanceVisible;
      })
      .flatMap(mapPose),
  };
  const slots = getStormwaterBaseSlots({ input, theme, volumes }).map(
    (entry) => {
      return _finalizeEntry(context, entry);
    },
  );
  return withStockTextClearance(
    slots,
    getStormwaterClearanceRelations(input),
  ).map(_clampClearedSlot);
}
