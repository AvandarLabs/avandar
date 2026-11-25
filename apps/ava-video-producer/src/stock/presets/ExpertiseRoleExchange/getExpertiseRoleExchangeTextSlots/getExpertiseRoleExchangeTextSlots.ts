import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  EXPERTISE_ITEM,
  createExpertiseNeighbor,
  getExpertiseSeatX,
  getExpertiseSlotDiagnostic,
  getExpertiseThemeMetrics,
  type ExpertiseFramePose,
} from "../ExpertiseRoleExchangeTextGeometry";
import { getExpertiseClearanceRelations } from "./getExpertiseClearanceRelations";
import { getExpertiseObstacleBoxes } from "./getExpertiseObstacleBoxes";
import { getExpertiseRoleExchangeTimelineFromTheme } from "./getExpertiseRoleExchangeTimelineFromTheme";
import {
  getExpertiseSummarySlots,
  type ExpertiseBuildContext,
  type ExpertiseSlotSpec,
} from "./getExpertiseSummarySlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ExpertiseRoleExchange.schema";

type SlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

const CANVAS_EDGES: StockBoundsEdges = {
  left: 0,
  top: 0,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
};

function _isAlwaysVisible(): boolean {
  return true;
}

function _createBaseSlot(
  theme: ResolvedVideoTheme,
  spec: Readonly<ExpertiseSlotSpec>,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      theme,
      EXPERTISE_ITEM,
      spec.fieldPath,
      spec.text,
      spec.x,
      spec.y,
      spec.width,
      spec.fontSize,
      spec.maxLines,
    ),
    slotId: spec.slotId,
  };
}

function _createClearedSlot(
  context: Readonly<ExpertiseBuildContext>,
  spec: Readonly<ExpertiseSlotSpec>,
): WrappedTextSlot {
  const baseSlot = _createBaseSlot(context.theme, spec);
  const motionKinds = spec.motionKinds ?? ["travel", "entrance", "reveal"];
  const motionToken = motionKinds.includes("travel")
    ? "motion.travel.easing"
    : motionKinds.includes("entrance")
      ? "motion.entrance.easing"
      : "motion.reveal.easing";
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: CANVAS_EDGES,
      obstacles: getExpertiseObstacleBoxes({
        input: context.input,
        timeline: context.timeline,
        metrics: context.metrics,
        isSlotVisible: spec.isSlotVisible,
      }),
    }),
    ...getExpertiseSlotDiagnostic({
      theme: context.theme,
      boxNeighbor: spec.boxNeighborId
        ? createExpertiseNeighbor(spec.boxNeighborId, "sketch.box")
        : undefined,
      shapeNeighbor: spec.shapeNeighborId
        ? createExpertiseNeighbor(spec.shapeNeighborId, "sketch.shape")
        : undefined,
      motionNeighbor: spec.motionNeighborId
        ? createExpertiseNeighbor(spec.motionNeighborId, motionToken)
        : undefined,
      motionKinds,
      checkExitEasing: spec.checkExitEasing,
    }),
  };
}

function _buildParticipantIdentitySlots(
  context: Readonly<ExpertiseBuildContext>,
  index: 0 | 1,
): WrappedTextSlot[] {
  const { input } = context;
  const person = input.people[index];
  const { labelX } = getExpertiseSeatX(input, index);
  const isPersonVisible = (pose: Readonly<ExpertiseFramePose>) => {
    return pose.peopleVisible[index];
  };
  const nameSlot = _createClearedSlot(context, {
    slotId: `people.${index}.label`,
    fieldPath: ["people", index, "label"],
    text: person.label,
    x: labelX,
    y: 95,
    width: 220,
    fontSize: 20,
    maxLines: 3,
    isSlotVisible: isPersonVisible,
    motionNeighborId: `people.${index}.reveal`,
    motionKinds: ["reveal"],
  });
  if (!input.showJobRoles) {
    return [nameSlot];
  }
  return [
    nameSlot,
    _createClearedSlot(context, {
      slotId: `people.${index}.roleLabel`,
      fieldPath: ["people", index, "roleLabel"],
      text: person.roleLabel,
      x: labelX,
      y: 185,
      width: 220,
      fontSize: 14,
      maxLines: 3,
      isSlotVisible: isPersonVisible,
      motionNeighborId: `people.${index}.reveal`,
      motionKinds: ["reveal"],
    }),
  ];
}

function _buildParticipantPhaseSlots(
  context: Readonly<ExpertiseBuildContext>,
  index: 0 | 1,
): WrappedTextSlot[] {
  const { input } = context;
  const personId = input.people[index].id;
  const statusX = index === 0 ? 60 : 680;
  return (["demonstrates", "learns"] as const).map((roleKey) => {
    const expectsExpert = roleKey === "demonstrates";
    return _createClearedSlot(context, {
      slotId: `people.${index}.${roleKey}`,
      fieldPath: ["labels", roleKey],
      text: input.labels[roleKey],
      x: statusX,
      y: 360,
      width: 220,
      fontSize: 14,
      maxLines: 4,
      isSlotVisible: (pose) => {
        const isExpert = input.topics[pose.topicIndex].expertId === personId;
        return (
          pose.peopleVisible[index] &&
          pose.demonstrateVisible &&
          isExpert === expectsExpert
        );
      },
      shapeNeighborId: "worktable.surface",
      motionNeighborId: `people.${index}.handoff`,
      motionKinds: ["travel", "entrance", "reveal"],
      checkExitEasing: true,
    });
  });
}

function _buildActiveTopicSlots(
  context: Readonly<ExpertiseBuildContext>,
): WrappedTextSlot[] {
  return ([0, 1] as const).map((topicIndex) => {
    return _createClearedSlot(context, {
      slotId: `topics.${topicIndex}.active`,
      fieldPath: ["topics", topicIndex, "label"],
      text: context.input.topics[topicIndex].label,
      x: 380,
      y: 245,
      width: 200,
      fontSize: 14,
      maxLines: 4,
      isSlotVisible: (pose) => {
        return pose.topicLabelVisible && pose.topicIndex === topicIndex;
      },
      boxNeighborId: "worktable.mat",
      shapeNeighborId: "worktable.tool",
      motionNeighborId: "worktable.tool",
      motionKinds: ["travel", "entrance", "reveal"],
      checkExitEasing: true,
    });
  });
}

/**
 * Declares every painted text slot for `expertise-role-exchange` in authored
 * viewBox coordinates, shared by Node preflight and SVG rendering.
 */
export function getExpertiseRoleExchangeTextSlots({
  input,
  theme,
}: Readonly<SlotsOptions>): TextSlot[] {
  const context: ExpertiseBuildContext = {
    input,
    theme,
    timeline: getExpertiseRoleExchangeTimelineFromTheme(input, theme),
    metrics: getExpertiseThemeMetrics(theme),
  };
  const declared: TextSlot[] = [
    _createClearedSlot(context, {
      slotId: "labels.example",
      fieldPath: ["labels", "example"],
      text: input.labels.example,
      x: 60,
      y: 34,
      width: 840,
      fontSize: 14,
      maxLines: 2,
      isSlotVisible: _isAlwaysVisible,
    }),
    ..._buildParticipantIdentitySlots(context, 0),
    ..._buildParticipantPhaseSlots(context, 0),
    ..._buildParticipantIdentitySlots(context, 1),
    ..._buildParticipantPhaseSlots(context, 1),
    ..._buildActiveTopicSlots(context),
    ...getExpertiseSummarySlots({
      context,
      createClearedSlot: _createClearedSlot,
    }),
  ];
  return [
    ...withStockTextClearance(declared, getExpertiseClearanceRelations(input)),
  ];
}
