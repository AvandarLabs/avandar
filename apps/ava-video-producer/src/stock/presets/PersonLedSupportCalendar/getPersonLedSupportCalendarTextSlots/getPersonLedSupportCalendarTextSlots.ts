import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  PLANNER_CALENDAR_ITEM,
  getPlannerThemeMetrics,
  getPlannerTimelineFromTheme,
} from "../PersonLedSupportCalendarTextGeometry";
import { getPlannerClearanceRelations } from "./getPlannerClearanceRelations";
import { getPlannerCommitmentSlots } from "./getPlannerCommitmentSlots";
import {
  PLANNER_CANVAS_EDGES,
  buildPlannerStaticClearedSlot,
  getPlannerGridSlots,
  type PlannerBuildContext,
} from "./getPlannerGridSlots";
import { getPlannerObstacleBoxes } from "./getPlannerObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../PersonLedSupportCalendar.schema";

type SceneLabelTuple = readonly [
  fieldPath: readonly string[],
  text: string,
  x: number,
  y: number,
  width: number,
  fontSize: FitTextSize,
  maxLines: number,
];

function _getSceneBaseSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  const specs: SceneLabelTuple[] = [
    [["people", "participant"], input.people.participant, 60, 40, 340, 14, 3],
    [["people", "worker"], input.people.worker, 560, 40, 340, 14, 3],
    [["copy", "goal"], input.copy.goal, 60, 490, 560, 16, 3],
    [["copy", "example"], input.copy.example, 60, 560, 840, 14, 2],
    [["copy", "agreement"], input.copy.agreement, 680, 490, 220, 14, 4],
  ];
  return specs.map(([fieldPath, text, x, y, width, fontSize, maxLines]) => {
    return getStockLabelSlot(
      theme,
      PLANNER_CALENDAR_ITEM,
      fieldPath,
      text,
      x,
      y,
      width,
      fontSize,
      maxLines,
    );
  });
}

function _getSceneSlots(
  context: Readonly<PlannerBuildContext>,
): WrappedTextSlot[] {
  const { input, theme, timeline, metrics } = context;
  return _getSceneBaseSlots(input, theme).map((baseSlot) => {
    const activePoses =
      baseSlot.slotId === "copy.agreement"
        ? timeline.filter((pose) => {
            return pose.agreementCopyVisible;
          })
        : timeline;
    return buildPlannerStaticClearedSlot({
      baseSlot,
      initial: PLANNER_CANVAS_EDGES,
      poses: activePoses,
      getObstacles: (pose) => {
        return getPlannerObstacleBoxes({
          input,
          pose,
          metrics,
          panelMode: "solid",
          includeGridCells: false,
          includeSupportCard: true,
        });
      },
      theme,
    });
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
 * Declares all people, grid, commitment, proposal, and agreement text slots
 * for `person-led-support-calendar`.
 */
export function getPersonLedSupportCalendarTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const context: PlannerBuildContext = {
    input,
    theme,
    timeline: getPlannerTimelineFromTheme(input, theme),
    metrics: getPlannerThemeMetrics(theme),
  };
  const slots = [
    ..._getSceneSlots(context),
    ...getPlannerGridSlots(context),
    ...getPlannerCommitmentSlots(context),
  ];
  const coexistsProposalAndAgreement = context.timeline.some((pose) => {
    return pose.isProposal && pose.agreementCopyVisible;
  });
  return withStockTextClearance(
    slots,
    getPlannerClearanceRelations({ input, coexistsProposalAndAgreement }),
  ).map(_clampClearedSlot);
}
