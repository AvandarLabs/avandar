import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  RETURNING_LEARNER_ITEM,
  createReturningNeighbor,
  getReturningSlotDiagnostic,
  getReturningThemeMetrics,
  getReturningTimelineFromTheme,
} from "../ReturningLearnerWorktableTextGeometry";
import {
  getReturningActivitySlots,
  type ReturningBuildContext,
} from "./getReturningLearnerWorktableActivitySlots";
import { getReturningLearnerWorktableClearanceRelations } from "./getReturningLearnerWorktableClearanceRelations";
import { getReturningWorktableObstacles } from "./getReturningLearnerWorktableObstacleBoxes";
import { getReturningMovingSlots } from "./getReturningMovingSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ReturningLearnerWorktable.schema";

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;

function _getPriorWorkBaseSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  return input.priorWork.flatMap((work, index) => {
    return [
      getStockLabelSlot(
        theme,
        RETURNING_LEARNER_ITEM,
        ["priorWork", index, "number"],
        String(index + 1),
        42 + index * 300,
        123,
        24,
        14,
        1,
      ),
      {
        ...getStockLabelSlot(
          theme,
          RETURNING_LEARNER_ITEM,
          ["priorWork", index, "label"],
          work.label,
          180 + index * 300,
          123,
          245,
          14,
          3,
        ),
        anchor: "middle" as const,
      },
    ];
  });
}

function _getPriorWorkSlots(
  context: Readonly<ReturningBuildContext>,
): WrappedTextSlot[] {
  const { input, theme, metrics } = context;
  const tableObstacles = getReturningWorktableObstacles(input, metrics);
  const priorDiagnostic = getReturningSlotDiagnostic({
    theme,
    shapeNeighbor: createReturningNeighbor("worktables", "sketch.shape"),
    motionNeighbor: createReturningNeighbor(
      "portfolio.travel",
      "motion.travel.easing",
    ),
  });
  return _getPriorWorkBaseSlots(input, theme).map((baseSlot) => {
    return {
      ...baseSlot,
      availableBounds: getBoundsClearedOfObstacles({
        bands: getStockSlotLineBounds(baseSlot),
        initial: CANVAS_EDGES,
        obstacles: tableObstacles,
      }),
      ...priorDiagnostic,
    };
  });
}

function _getHeaderSlots(
  context: Readonly<ReturningBuildContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const periodSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      RETURNING_LEARNER_ITEM,
      ["periodLabels"],
      input.periodLabels.return,
      480,
      45,
      850,
      18,
      1,
    ),
    anchor: "middle",
    envelopeTexts: [
      input.periodLabels.before,
      input.periodLabels.interruption,
      input.periodLabels.return,
    ],
  };
  const retainedSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      RETURNING_LEARNER_ITEM,
      ["activityLabels", "retained"],
      input.activityLabels.retained,
      480,
      82,
      850,
      14,
      1,
    ),
    anchor: "middle",
  };
  return [periodSlot, retainedSlot, ..._getPriorWorkSlots(context)];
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

function _getMountedActivityIndices(
  input: Readonly<Input>,
  timeline: ReturningBuildContext["timeline"],
): number[] {
  return input.returnActivities
    .map((_activity, index) => {
      return index;
    })
    .filter((index) => {
      return timeline.some((pose) => {
        return pose.activityProgress[index] === 1;
      });
    });
}

function _getCaptionSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      theme,
      RETURNING_LEARNER_ITEM,
      ["caption"],
      input.caption,
      480,
      579,
      850,
      14,
      1,
    ),
    anchor: "middle",
  };
}

/**
 * Declares heading, moving portfolio, teacher, activity badge, conditional
 * activity caption, and footer slots for `returning-learner-worktable`.
 */
export function getReturningLearnerWorktableTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const timeline = getReturningTimelineFromTheme(input, theme);
  const context: ReturningBuildContext = {
    input,
    theme,
    timeline,
    metrics: getReturningThemeMetrics(theme),
  };
  const mountedIndices = _getMountedActivityIndices(input, timeline);
  const slots = [
    ..._getHeaderSlots(context),
    ...getReturningMovingSlots(context),
    ...getReturningActivitySlots(context, mountedIndices),
    _getCaptionSlot(input, theme),
  ];
  return withStockTextClearance(
    slots,
    getReturningLearnerWorktableClearanceRelations(input, mountedIndices),
  ).map(_clampClearedSlot);
}
