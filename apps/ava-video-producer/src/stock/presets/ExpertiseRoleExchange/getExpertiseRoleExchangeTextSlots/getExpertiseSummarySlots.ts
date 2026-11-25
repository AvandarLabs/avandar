import { propEq } from "@avandar/utils";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../ExpertiseRoleExchange.schema";
import type {
  ExpertiseFramePose,
  ExpertiseThemeMetrics,
} from "../ExpertiseRoleExchangeTextGeometry";

/** Shared context passed between expertise-exchange slot builders. */
export type ExpertiseBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly ExpertiseFramePose[];
  metrics: ExpertiseThemeMetrics;
};

/** Specification for one cleared `expertise-role-exchange` slot. */
export type ExpertiseSlotSpec = {
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
  isSlotVisible: (pose: Readonly<ExpertiseFramePose>) => boolean;
  boxNeighborId?: string;
  shapeNeighborId?: string;
  motionNeighborId?: string;
  motionKinds?: ReadonlyArray<"travel" | "entrance" | "reveal">;
  checkExitEasing?: boolean;
};

type SummarySlotsOptions = {
  context: Readonly<ExpertiseBuildContext>;
  createClearedSlot: (
    context: Readonly<ExpertiseBuildContext>,
    spec: Readonly<ExpertiseSlotSpec>,
  ) => WrappedTextSlot;
};

function _isSummaryVisible(pose: Readonly<ExpertiseFramePose>): boolean {
  return pose.summaryVisible;
}

function _getAttributionColumns(
  input: Readonly<Input>,
  topicIndex: number,
): ReadonlyArray<{
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  width: number;
}> {
  const topic = input.topics[topicIndex];
  const expertIndex = Math.max(
    0,
    input.people.findIndex(propEq("id", topic.expertId)),
  );
  return [
    {
      slotId: `topics.${topicIndex}.attribution`,
      fieldPath: ["topics", topicIndex, "label"],
      text: topic.label,
      x: 60,
      width: 270,
    },
    {
      slotId: `topics.${topicIndex}.expert`,
      fieldPath: ["people", expertIndex, "label"],
      text: input.people[expertIndex].label,
      x: 390,
      width: 210,
    },
    {
      slotId: `topics.${topicIndex}.demonstrates`,
      fieldPath: ["labels", "demonstrates"],
      text: input.labels.demonstrates,
      x: 650,
      width: 250,
    },
  ];
}

function _buildAttributionRowSlots(
  options: Readonly<SummarySlotsOptions>,
  topicIndex: number,
): WrappedTextSlot[] {
  const { context, createClearedSlot } = options;
  const rowY = 445 + topicIndex * 65;
  const shapeNeighborId = topicIndex === 0 ? "worktable.surface" : undefined;
  return _getAttributionColumns(context.input, topicIndex).map((column) => {
    return createClearedSlot(context, {
      ...column,
      y: rowY,
      fontSize: 14,
      maxLines: 3,
      isSlotVisible: _isSummaryVisible,
      shapeNeighborId,
      motionNeighborId: "summary.reveal",
      motionKinds: ["reveal"],
    });
  });
}

/**
 * Declares topic attribution and closing summary slots for
 * `expertise-role-exchange`.
 */
export function getExpertiseSummarySlots(
  options: Readonly<SummarySlotsOptions>,
): WrappedTextSlot[] {
  const { context, createClearedSlot } = options;
  const attributionSlots = context.input.topics.flatMap((_topic, index) => {
    return _buildAttributionRowSlots(options, index);
  });
  const closingSlot = createClearedSlot(context, {
    slotId: "closingLabel",
    fieldPath: ["closingLabel"],
    text: context.input.closingLabel,
    x: 60,
    y: 580,
    width: 840,
    fontSize: 14,
    maxLines: 1,
    isSlotVisible: (pose) => {
      return pose.closingVisible;
    },
    motionNeighborId: "closing.reveal",
    motionKinds: ["reveal"],
  });
  return [...attributionSlots, closingSlot];
}
