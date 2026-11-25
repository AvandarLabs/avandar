import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  SHARED_JIG_ITEM,
  createJigNeighbor,
  getJigSlotDiagnostic,
  getJigThemeMetrics,
  getJigTimelineFromTheme,
} from "../SharedJigPreparationTextGeometry";
import { getJigClearanceRelations } from "./getJigClearanceRelations";
import {
  getJigMovingAndStationSlots,
  type JigBuildContext,
} from "./getJigMovingAndStationSlots";
import { getJigObstaclesForPose } from "./getJigObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../SharedJigPreparation.schema";

type TopCaptionSpec = {
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  y: number;
  fontSize: 14 | 24;
  maxLines: number;
  minFrame: number;
  maxFrame: number;
};

function _buildTopCaptionSlot(
  context: Readonly<JigBuildContext>,
  spec: Readonly<TopCaptionSpec>,
): WrappedTextSlot {
  const { input, theme, timeline, metrics } = context;
  const baseSlot = getStockLabelSlot(
    theme,
    SHARED_JIG_ITEM,
    spec.fieldPath,
    spec.text,
    48,
    spec.y,
    864,
    spec.fontSize,
    spec.maxLines,
  );
  const obstacles = timeline
    .filter((pose) => {
      return pose.frame >= spec.minFrame && pose.frame <= spec.maxFrame;
    })
    .flatMap((pose) => {
      return getJigObstaclesForPose(input, pose, metrics);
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
    ...getJigSlotDiagnostic({
      theme,
      motionNeighbor: createJigNeighbor("guide.travel", "motion.travel.easing"),
    }),
  };
}

function _getTopCaptionSpecs(
  labels: Readonly<Input["labels"]>,
): TopCaptionSpec[] {
  return [
    {
      fieldPath: ["labels", "prepare"],
      text: labels.prepare,
      y: 66,
      fontSize: 24,
      maxLines: 2,
      minFrame: 0,
      maxFrame: 48,
    },
    {
      fieldPath: ["labels", "apply"],
      text: labels.apply,
      y: 66,
      fontSize: 24,
      maxLines: 2,
      minFrame: 49,
      maxFrame: 130,
    },
    {
      fieldPath: ["labels", "retained"],
      text: labels.retained,
      y: 66,
      fontSize: 24,
      maxLines: 2,
      minFrame: 131,
      maxFrame: 179,
    },
    {
      fieldPath: ["labels", "example"],
      text: labels.example,
      y: 24,
      fontSize: 14,
      maxLines: 1,
      minFrame: 0,
      maxFrame: 179,
    },
  ];
}

function _getTopCaptionSlots(
  context: Readonly<JigBuildContext>,
): WrappedTextSlot[] {
  return _getTopCaptionSpecs(context.input.labels).map((spec) => {
    return _buildTopCaptionSlot(context, spec);
  });
}

/**
 * Declares every action, example, collaborator, maker, and guide text slot for
 * `shared-jig-preparation` with full-timeline 2D obstacle and neighbor bounds.
 */
export function getSharedJigPreparationTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const context: JigBuildContext = {
    input,
    theme,
    timeline: getJigTimelineFromTheme(input, theme),
    metrics: getJigThemeMetrics(theme),
  };
  const slots = [
    ..._getTopCaptionSlots(context),
    ...getJigMovingAndStationSlots(context),
  ];
  return [...withStockTextClearance(slots, getJigClearanceRelations(input))];
}
