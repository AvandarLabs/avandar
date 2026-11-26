import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  LINKED_PARAMETER_REHEARSAL_ITEM,
  getRehearsalThemeMetrics,
  getRehearsalTimelineFromTheme,
  type RehearsalFramePose,
} from "../LinkedParameterRehearsalTextGeometry";
import { getRehearsalClearanceRelations } from "./getRehearsalClearanceRelations";
import {
  finalizeRehearsalSlot,
  getRehearsalRulerSlots,
  type RehearsalBuildContext,
} from "./getRehearsalRulerSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../LinkedParameterRehearsal.schema";

const PHASE_SPECS = [
  {
    field: "baseline" as const,
    isVisible: (pose: Readonly<RehearsalFramePose>) => {
      return pose.introVisible && pose.frame < 84;
    },
  },
  {
    field: "trial" as const,
    isVisible: (pose: Readonly<RehearsalFramePose>) => {
      return pose.introVisible && pose.frame >= 84 && pose.frame < 144;
    },
  },
  {
    field: "restored" as const,
    isVisible: (pose: Readonly<RehearsalFramePose>) => {
      return pose.introVisible && pose.frame >= 144;
    },
  },
] as const;

function _getPhaseSlots(
  context: Readonly<RehearsalBuildContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  return PHASE_SPECS.map(({ field, isVisible }) => {
    const baseSlot = getStockLabelSlot(
      theme,
      LINKED_PARAMETER_REHEARSAL_ITEM,
      ["phaseLabels", field],
      input.phaseLabels[field],
      64,
      102,
      832,
      18,
      2,
    );
    return finalizeRehearsalSlot({
      context,
      baseSlot,
      isVisible,
      includeShapeNeighbor: true,
    });
  });
}

function _getHeaderSlots(
  context: Readonly<RehearsalBuildContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const hasBlankPhaseSeparator = [
    input.phaseLabels.baseline,
    input.phaseLabels.trial,
    input.phaseLabels.restored,
  ].some((label) => {
    return label.trim().length === 0;
  });
  const contextSlot = getStockLabelSlot(
    theme,
    LINKED_PARAMETER_REHEARSAL_ITEM,
    ["contextLabel"],
    input.contextLabel,
    64,
    48,
    832,
    14,
    2,
  );
  return [
    finalizeRehearsalSlot({
      context,
      baseSlot: contextSlot,
      isVisible: (pose) => {
        return pose.introVisible;
      },
      includeShapeNeighbor: hasBlankPhaseSeparator,
    }),
    ..._getPhaseSlots(context),
  ];
}

function _getRuleSlot(
  context: Readonly<RehearsalBuildContext>,
  index: number,
  laneY: number,
  isVisible: (pose: Readonly<RehearsalFramePose>) => boolean,
): WrappedTextSlot {
  const { input, theme } = context;
  const output = input.outputs[index];
  const baseSlot = getStockLabelSlot(
    theme,
    LINKED_PARAMETER_REHEARSAL_ITEM,
    ["outputs", index, "rule"],
    `${output.multiplier} × ${input.source.label} + (${output.offset})`,
    32,
    laneY + 56,
    896,
    12,
    1,
  );
  return finalizeRehearsalSlot({
    context,
    baseSlot,
    isVisible,
    includeShapeNeighbor: true,
  });
}

function _getOutputSlots(
  context: Readonly<RehearsalBuildContext>,
): WrappedTextSlot[] {
  const { input, timeline } = context;
  return input.outputs.flatMap((output, index) => {
    const laneY = 252 + index * 90;
    const isVisible = (pose: Readonly<RehearsalFramePose>) => {
      return pose.outputVisible[index];
    };
    const rulerSlots = getRehearsalRulerSlots(context, {
      prefix: `outputs.${index}`,
      fieldPrefix: ["outputs", index],
      label: output.label,
      unit: output.unit,
      min: output.min,
      max: output.max,
      laneY,
      frameTexts: timeline.map((pose) => {
        return String(pose.outputValues[index]);
      }),
      isVisible,
    });
    return input.showRules
      ? [...rulerSlots, _getRuleSlot(context, index, laneY, isVisible)]
      : rulerSlots;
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
 * Declares header, phase, source ruler, output ruler, and optional affine rule
 * text slots for `linked-parameter-rehearsal`.
 */
export function getLinkedParameterRehearsalTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const timeline = getRehearsalTimelineFromTheme(input, theme);
  const context: RehearsalBuildContext = {
    input,
    theme,
    timeline,
    metrics: getRehearsalThemeMetrics(theme),
  };
  const sourceSlots = getRehearsalRulerSlots(context, {
    prefix: "source",
    fieldPrefix: ["source"],
    label: input.source.label,
    unit: input.source.unit,
    min: input.source.min,
    max: input.source.max,
    laneY: 170,
    frameTexts: timeline.map((pose) => {
      return String(pose.sourceValue);
    }),
    isVisible: (pose) => {
      return pose.introVisible;
    },
  });
  const slots = [
    ..._getHeaderSlots(context),
    ...sourceSlots,
    ..._getOutputSlots(context),
  ];
  return withStockTextClearance(
    slots,
    getRehearsalClearanceRelations(input),
  ).map(_clampClearedSlot);
}
