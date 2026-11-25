import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  SCHEDULE_BUFFER_ITEM,
  createScheduleNeighbor,
  getScheduleSlotDiagnostic,
  getScheduleThemeMetrics,
  getScheduleTimelineFromTheme,
} from "../ScheduleBufferTextGeometry";
import {
  getScheduleCardSlots,
  type ScheduleBuildContext,
} from "./getScheduleCardSlots";
import { getScheduleClearanceRelations } from "./getScheduleClearanceRelations";
import { getScheduleTopObstaclesForPose } from "./getScheduleTopObstaclesForPose";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ScheduleBuffer.schema";

function _getBackdropBaseSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  return [
    getStockLabelSlot(
      theme,
      SCHEDULE_BUFFER_ITEM,
      ["resultLabel"],
      input.resultLabel,
      40,
      64,
      880,
      24,
      2,
    ),
    getStockLabelSlot(
      theme,
      SCHEDULE_BUFFER_ITEM,
      ["scheduleLabels", "deadline"],
      input.scheduleLabels.deadline,
      690,
      164,
      230,
      16,
      3,
    ),
  ];
}

function _getBackdropSlots(
  context: Readonly<ScheduleBuildContext>,
): WrappedTextSlot[] {
  const { input, theme, timeline, metrics } = context;
  const obstacles = timeline.flatMap((pose) => {
    return getScheduleTopObstaclesForPose(input, pose, metrics);
  });
  const diagnostic = getScheduleSlotDiagnostic({
    theme,
    boxNeighbor: createScheduleNeighbor("interruption.segment", "sketch.box"),
    shapeNeighbor: createScheduleNeighbor("deadline.pin", "sketch.shape"),
    motionNeighbor: createScheduleNeighbor(
      "schedule.travel",
      "motion.travel.easing",
    ),
  });
  return _getBackdropBaseSlots(input, theme).map((baseSlot) => {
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
      ...diagnostic,
    };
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
 * Declares backdrop heading and external card text slots for `schedule-buffer`,
 * including exact tenth-step formatted reserve readout envelopes.
 */
export function getScheduleBufferTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const context: ScheduleBuildContext = {
    input,
    theme,
    timeline: getScheduleTimelineFromTheme(input, theme),
    metrics: getScheduleThemeMetrics(theme),
  };
  const slots = [
    ..._getBackdropSlots(context),
    ...getScheduleCardSlots(context),
  ];
  return withStockTextClearance(
    slots,
    getScheduleClearanceRelations(input),
  ).map(_clampClearedSlot);
}
