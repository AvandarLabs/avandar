import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  PRIORITY_INSERTION_ITEM,
  createPriorityNeighbor,
  getPrioritySlotDiagnostic,
  getPriorityThemeMetrics,
  getPriorityTimelineFromTheme,
  type PriorityFramePose,
} from "../PriorityInsertionTextGeometry";
import {
  getPriorityCardSlots,
  type PriorityBuildContext,
} from "./getPriorityCardSlots";
import { getPriorityClearanceRelations } from "./getPriorityClearanceRelations";
import { getPriorityStaticObstaclesForPose } from "./getPriorityObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../PriorityInsertion.schema";

function _finalizeStaticSlot(
  context: Readonly<PriorityBuildContext>,
  baseSlot: WrappedTextSlot,
  isVisible: (pose: Readonly<PriorityFramePose>) => boolean,
  includeBoxNeighbor: boolean,
): WrappedTextSlot {
  const { input, theme, timeline } = context;
  const obstacles = timeline.filter(isVisible).flatMap((pose) => {
    return getPriorityStaticObstaclesForPose(input, pose);
  });
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: {
        left: STOCK_TEXT_CANVAS.x,
        top: STOCK_TEXT_CANVAS.y,
        right: STOCK_TEXT_CANVAS.width,
        bottom: STOCK_TEXT_CANVAS.height,
      },
      obstacles,
    }),
    ...getPrioritySlotDiagnostic({
      theme,
      boxNeighbor: includeBoxNeighbor
        ? createPriorityNeighbor("queue.card", "sketch.box")
        : undefined,
      shapeNeighbor: createPriorityNeighbor("service.guide", "sketch.shape"),
      motionNeighbor: createPriorityNeighbor(
        "queue.travel",
        "motion.travel.easing",
      ),
    }),
  };
}

function _getHeadingSlots(
  context: Readonly<PriorityBuildContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const serviceSlot = getStockLabelSlot(
    theme,
    PRIORITY_INSERTION_ITEM,
    ["serviceLabel"],
    input.serviceLabel,
    100,
    108,
    400,
    20,
    2,
  );
  const prioritySlot = getStockLabelSlot(
    theme,
    PRIORITY_INSERTION_ITEM,
    ["priorityLabel"],
    input.priorityLabel,
    590,
    100,
    340,
    18,
    3,
  );
  return [
    _finalizeStaticSlot(
      context,
      serviceSlot,
      (pose) => {
        return pose.headerVisible;
      },
      true,
    ),
    _finalizeStaticSlot(
      context,
      prioritySlot,
      (pose) => {
        return pose.bracketVisible;
      },
      true,
    ),
  ];
}

function _getPositionSlots(
  context: Readonly<PriorityBuildContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  return Array.from({ length: input.queue.length + 1 }, (_unused, index) => {
    const baseSlot: WrappedTextSlot = {
      ...getStockLabelSlot(
        theme,
        PRIORITY_INSERTION_ITEM,
        ["queue"],
        String(index + 1),
        65,
        218 + 58 * index,
        30,
        14,
        1,
      ),
      slotId: `positions.${index}`,
      breakLongWords: false,
      anchor: "end",
    };
    return _finalizeStaticSlot(
      context,
      baseSlot,
      (pose) => {
        return pose.headerVisible;
      },
      false,
    );
  });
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
 * Declares heading, position number, queue card, and incoming card text slots
 * for `priority-insertion` across every animated pose and obstacle.
 */
export function getPriorityInsertionTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const context: PriorityBuildContext = {
    input,
    theme,
    timeline: getPriorityTimelineFromTheme(input, theme),
    metrics: getPriorityThemeMetrics(theme),
  };
  const slots = [
    ..._getHeadingSlots(context),
    ..._getPositionSlots(context),
    ...getPriorityCardSlots(context),
  ];
  return withStockTextClearance(
    slots,
    getPriorityClearanceRelations(input),
  ).map(_clampClearedSlot);
}
