import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  REJECT_AND_REPLACE_ITEM,
  createRejectNeighbor,
  getRejectSlotDiagnostic,
  getRejectThemeMetrics,
  getRejectTimelineFromTheme,
} from "../RejectAndReplaceTextGeometry";
import { getRejectClearanceRelations } from "./getRejectClearanceRelations";
import { getRejectCriterionObstaclesForPose } from "./getRejectObstacleBoxes";
import {
  getRejectOptionSlots,
  type RejectBuildContext,
} from "./getRejectOptionSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../RejectAndReplace.schema";

function _getCriterionSlotDiagnostic(
  context: Readonly<RejectBuildContext>,
): ReturnType<typeof getRejectSlotDiagnostic> {
  return getRejectSlotDiagnostic({
    theme: context.theme,
    boxNeighbor: createRejectNeighbor("selection.slot", "sketch.box"),
    edgeNeighbor: context.input.showCriterionLink
      ? createRejectNeighbor("criterion.link", "components.Edge.sketch")
      : undefined,
    motionNeighbor: createRejectNeighbor(
      "option.travel",
      "motion.travel.easing",
    ),
  });
}

function _buildCriterionSlot(
  context: Readonly<RejectBuildContext>,
): WrappedTextSlot {
  const { input, theme, timeline, metrics } = context;
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      REJECT_AND_REPLACE_ITEM,
      ["criterion"],
      input.criterion,
      480,
      60,
      840,
      24,
      3,
    ),
    anchor: "middle",
  };
  const obstacles = timeline
    .filter((pose) => {
      return pose.criterionVisible;
    })
    .flatMap((pose) => {
      return getRejectCriterionObstaclesForPose(input, pose, metrics);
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
    ..._getCriterionSlotDiagnostic(context),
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
 * Declares all seven criterion, decision, option, and rationale text slots for
 * `reject-and-replace` across shrinking panels, travel, markers, and link.
 */
export function getRejectAndReplaceTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const context: RejectBuildContext = {
    input,
    theme,
    timeline: getRejectTimelineFromTheme(theme),
    metrics: getRejectThemeMetrics(theme),
  };
  const slots = [
    _buildCriterionSlot(context),
    ...getRejectOptionSlots(context),
  ];
  return withStockTextClearance(slots, getRejectClearanceRelations()).map(
    _clampClearedSlot,
  );
}
