import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  createShadeNeighbor,
  getShadeInstallationAnchors,
  getShadeSlotDiagnostic,
  getShadeThemeMetrics,
  getShadeTimelineFromTheme,
  type ShadeFramePose,
} from "../StreetShadeInstallationTextGeometry";
import {
  getShadeBaseSlots,
  type ShadeBaseSlotEntry,
} from "./getShadeBaseSlots";
import { getShadeClearanceRelations } from "./getShadeClearanceRelations";
import { getShadeObstaclesForPose } from "./getShadeObstaclesForPose";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../StreetShadeInstallation.schema";

type FinalizeContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  hasAddedShade: boolean;
  allObstacles: readonly StockObstacleBox[];
  balanceObstacles: readonly StockObstacleBox[];
};

function _finalizeEntry(
  context: Readonly<FinalizeContext>,
  entry: Readonly<ShadeBaseSlotEntry>,
): WrappedTextSlot {
  const { input, theme, hasAddedShade, allObstacles, balanceObstacles } =
    context;
  return {
    ...entry.slot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(entry.slot),
      initial: {
        left: STOCK_TEXT_CANVAS.x,
        top: STOCK_TEXT_CANVAS.y,
        right: STOCK_TEXT_CANVAS.width,
        bottom: STOCK_TEXT_CANVAS.height,
      },
      obstacles: entry.isBalance ? balanceObstacles : allObstacles,
    }),
    ...getShadeSlotDiagnostic({
      theme,
      hasAddedShade,
      showAreaBalance: input.showAreaBalance,
      boxNeighbor: createShadeNeighbor("zones.ground", "sketch.box"),
      shapeNeighbor: createShadeNeighbor(
        "installations.structure",
        "sketch.shape",
      ),
      motionNeighbor: createShadeNeighbor(
        "installations.footprint",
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
 * Declares header, zone, installation legend, conditional area balance, and
 * disclaimer text slots for `street-shade-installation`.
 */
export function getStreetShadeInstallationTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const anchors = getShadeInstallationAnchors(input);
  const metrics = getShadeThemeMetrics(theme);
  const timeline = getShadeTimelineFromTheme(input, theme);
  const mapPose = (pose: Readonly<ShadeFramePose>) => {
    return getShadeObstaclesForPose({ input, anchors, pose, metrics });
  };
  const context: FinalizeContext = {
    input,
    theme,
    hasAddedShade: input.installations.some((item) => {
      return item.addedShadeM2 > 0;
    }),
    allObstacles: timeline.flatMap(mapPose),
    balanceObstacles: timeline
      .filter((pose) => {
        return pose.balanceVisible;
      })
      .flatMap(mapPose),
  };
  const slots = getShadeBaseSlots(input, theme).map((entry) => {
    return _finalizeEntry(context, entry);
  });
  return withStockTextClearance(slots, getShadeClearanceRelations(input)).map(
    _clampClearedSlot,
  );
}
