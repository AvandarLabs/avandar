import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  UNCERTAINTY_UNFOLD_ITEM,
  createUncertaintyNeighbor,
  getUncertaintySlotDiagnostic,
  type UncertaintyAxisPositions,
  type UncertaintyFramePose,
  type UncertaintyThemeMetrics,
} from "../UncertaintyUnfoldTextGeometry";
import { getUncertaintyObstaclesForPose } from "./getUncertaintyObstaclesForPose";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../UncertaintyUnfold.schema";

/** Shared theme, axis-position, and timeline context for slot builders. */
export type UncertaintyBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  positions: Readonly<UncertaintyAxisPositions>;
  timeline: readonly UncertaintyFramePose[];
  metrics: Readonly<UncertaintyThemeMetrics>;
};

type SlotFinalizeOptions = {
  baseSlot: WrappedTextSlot;
  isVisible: (pose: Readonly<UncertaintyFramePose>) => boolean;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
};

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;

function _isIntro(pose: Readonly<UncertaintyFramePose>): boolean {
  return pose.introVisible;
}

function _isUnfold(pose: Readonly<UncertaintyFramePose>): boolean {
  return pose.introVisible && pose.unfold > 0;
}

function _getReferenceSlot(
  context: Readonly<UncertaintyBuildContext>,
  bladeNeighbor: TextSlotIdentity,
): WrappedTextSlot[] {
  if (!context.input.reference) {
    return [];
  }
  return [
    finalizeUncertaintySlot(context, {
      baseSlot: {
        ...getStockLabelSlot(
          context.theme,
          UNCERTAINTY_UNFOLD_ITEM,
          ["reference", "label"],
          context.input.reference.label,
          480,
          182,
          760,
          16,
          2,
        ),
        anchor: "middle",
      },
      isVisible: (pose) => {
        return pose.introVisible && pose.referenceProgress > 0;
      },
      shapeNeighbor: bladeNeighbor,
    }),
  ];
}

function _getUnitSlot(
  context: Readonly<UncertaintyBuildContext>,
): WrappedTextSlot {
  const { input, theme } = context;
  return finalizeUncertaintySlot(context, {
    baseSlot: {
      ...getStockLabelSlot(
        theme,
        UNCERTAINTY_UNFOLD_ITEM,
        ["axis", "unit"],
        input.axis.unit,
        480,
        430,
        760,
        14,
        1,
      ),
      anchor: "middle",
    },
    isVisible: _isUnfold,
    boxNeighbor: input.showValues
      ? undefined
      : createUncertaintyNeighbor("interval.band", "sketch.box"),
    shapeNeighbor: input.showValues
      ? undefined
      : createUncertaintyNeighbor("axis.ruler", "sketch.shape"),
  });
}

/** Finalizes one `uncertainty-unfold` slot with obstacle and theme bounds. */
export function finalizeUncertaintySlot(
  context: Readonly<UncertaintyBuildContext>,
  options: Readonly<SlotFinalizeOptions>,
): WrappedTextSlot {
  const { input, theme, positions, timeline, metrics } = context;
  const { baseSlot, isVisible, boxNeighbor, shapeNeighbor } = options;
  const bands = getStockSlotLineBounds(baseSlot);
  const obstacles = timeline.filter(isVisible).flatMap((pose) => {
    return getUncertaintyObstaclesForPose(
      input,
      positions,
      pose,
      metrics,
      bands,
    );
  });
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands,
      initial: CANVAS_EDGES,
      obstacles,
    }),
    ...getUncertaintySlotDiagnostic({
      theme,
      boxNeighbor,
      shapeNeighbor,
      motionNeighbor: createUncertaintyNeighbor(
        "interval.band",
        "motion.travel.easing",
      ),
    }),
  };
}

/** Declares top context, estimate, and optional reference slots. */
export function getUncertaintyTopSlots(
  context: Readonly<UncertaintyBuildContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const bladeNeighbor = createUncertaintyNeighbor(
    "reference.blade",
    "sketch.shape",
  );
  const contextSlot = finalizeUncertaintySlot(context, {
    baseSlot: getStockLabelSlot(
      theme,
      UNCERTAINTY_UNFOLD_ITEM,
      ["contextLabel"],
      input.contextLabel,
      100,
      56,
      760,
      14,
      2,
    ),
    isVisible: _isIntro,
  });
  const estimateSlot = finalizeUncertaintySlot(context, {
    baseSlot: getStockLabelSlot(
      theme,
      UNCERTAINTY_UNFOLD_ITEM,
      ["estimate", "label"],
      input.estimate.label,
      100,
      128,
      760,
      20,
      2,
    ),
    isVisible: _isIntro,
    shapeNeighbor: input.reference ? bladeNeighbor : undefined,
  });
  return [
    contextSlot,
    estimateSlot,
    ..._getReferenceSlot(context, bladeNeighbor),
  ];
}

/** Declares unit, interval meaning, and interpretation bottom slots. */
export function getUncertaintyBottomSlots(
  context: Readonly<UncertaintyBuildContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const intervalSlot = finalizeUncertaintySlot(context, {
    baseSlot: getStockLabelSlot(
      theme,
      UNCERTAINTY_UNFOLD_ITEM,
      ["interval", "label"],
      input.interval.label,
      100,
      466,
      760,
      18,
      3,
    ),
    isVisible: _isUnfold,
  });
  const interpretationSlot = finalizeUncertaintySlot(context, {
    baseSlot: getStockLabelSlot(
      theme,
      UNCERTAINTY_UNFOLD_ITEM,
      ["interpretation"],
      input.interpretation,
      100,
      540,
      760,
      14,
      3,
    ),
    isVisible: (pose) => {
      return pose.interpretationVisible;
    },
  });
  return [_getUnitSlot(context), intervalSlot, interpretationSlot];
}
