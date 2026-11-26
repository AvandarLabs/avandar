import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import {
  getStockSlotLineBounds,
  type StockSlotLineBox,
} from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  LINKED_PARAMETER_REHEARSAL_ITEM,
  createRehearsalNeighbor,
  getRehearsalSlotDiagnostic,
  type RehearsalFramePose,
  type RehearsalThemeMetrics,
} from "../LinkedParameterRehearsalTextGeometry";
import { getRehearsalObstaclesForPose } from "./getRehearsalObstaclesForPose";
import { getRehearsalValueEnvelopeTexts } from "./getRehearsalValueEnvelopeTexts";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../LinkedParameterRehearsal.schema";

/** Shared theme, timeline, and ruler metrics for rehearsal slot builders. */
export type RehearsalBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly RehearsalFramePose[];
  metrics: Readonly<RehearsalThemeMetrics>;
};

type RehearsalRulerSpec = {
  prefix: string;
  fieldPrefix: ReadonlyArray<string | number>;
  label: string;
  unit: string;
  min: number;
  max: number;
  laneY: number;
  frameTexts: readonly string[];
  isVisible: (pose: Readonly<RehearsalFramePose>) => boolean;
};

function _getAllSlotBands(slot: WrappedTextSlot): StockSlotLineBox[] {
  const texts = [...new Set([slot.text, ...(slot.envelopeTexts ?? [])])];
  return texts.flatMap((text) => {
    return getStockSlotLineBounds({ ...slot, text, envelopeTexts: undefined });
  });
}

function _buildRangeTickSlots(
  theme: ResolvedVideoTheme,
  spec: Readonly<RehearsalRulerSpec>,
): WrappedTextSlot[] {
  const { fieldPrefix, min, max, laneY } = spec;
  const maxBase = getStockLabelSlot(
    theme,
    LINKED_PARAMETER_REHEARSAL_ITEM,
    [...fieldPrefix, "max"],
    String(max),
    650,
    laneY + 24,
    128,
    12,
    2,
  );
  return [
    getStockLabelSlot(
      theme,
      LINKED_PARAMETER_REHEARSAL_ITEM,
      [...fieldPrefix, "min"],
      String(min),
      380,
      laneY + 24,
      128,
      12,
      2,
    ),
    { ...maxBase, anchor: "end" },
  ];
}

function _buildLabelAndUnitSlots(
  theme: ResolvedVideoTheme,
  spec: Readonly<RehearsalRulerSpec>,
): WrappedTextSlot[] {
  const { fieldPrefix, label, unit, laneY } = spec;
  return [
    getStockLabelSlot(
      theme,
      LINKED_PARAMETER_REHEARSAL_ITEM,
      [...fieldPrefix, "label"],
      label,
      64,
      laneY - 14,
      270,
      14,
      3,
    ),
    getStockLabelSlot(
      theme,
      LINKED_PARAMETER_REHEARSAL_ITEM,
      [...fieldPrefix, "unit"],
      unit,
      716,
      laneY - 14,
      180,
      12,
      2,
    ),
  ];
}

type FinalizeRehearsalSlotOptions = {
  context: Readonly<RehearsalBuildContext>;
  baseSlot: WrappedTextSlot;
  isVisible: (pose: Readonly<RehearsalFramePose>) => boolean;
  includeShapeNeighbor: boolean;
};

/** Finalizes one rehearsal slot against coexisting frame obstacles. */
export function finalizeRehearsalSlot({
  context,
  baseSlot,
  isVisible,
  includeShapeNeighbor,
}: Readonly<FinalizeRehearsalSlotOptions>): WrappedTextSlot {
  const { input, theme, timeline, metrics } = context;
  const obstacles = timeline.filter(isVisible).flatMap((pose) => {
    return getRehearsalObstaclesForPose(input, pose, metrics);
  });
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: _getAllSlotBands(baseSlot),
      initial: {
        left: STOCK_TEXT_CANVAS.x,
        top: STOCK_TEXT_CANVAS.y,
        right: STOCK_TEXT_CANVAS.width,
        bottom: STOCK_TEXT_CANVAS.height,
      },
      obstacles,
    }),
    ...getRehearsalSlotDiagnostic({
      theme,
      shapeNeighbor: includeShapeNeighbor
        ? createRehearsalNeighbor("rehearsal.rulers", "sketch.shape")
        : undefined,
      motionNeighbor: createRehearsalNeighbor(
        "rehearsal.motion",
        "motion.travel.easing",
      ),
    }),
  };
}

/** Declares label, range ticks, unit, and animated value slots for a ruler. */
export function getRehearsalRulerSlots(
  context: Readonly<RehearsalBuildContext>,
  spec: Readonly<RehearsalRulerSpec>,
): WrappedTextSlot[] {
  const { theme } = context;
  const valueBase: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      LINKED_PARAMETER_REHEARSAL_ITEM,
      [...spec.fieldPrefix, "value"],
      spec.frameTexts[0],
      716,
      spec.laneY + 20,
      180,
      14,
      2,
    ),
    slotId: `${spec.prefix}.value`,
  };
  const valueSlot: WrappedTextSlot = {
    ...valueBase,
    envelopeTexts: getRehearsalValueEnvelopeTexts(valueBase, spec.frameTexts),
  };
  const [labelSlot, unitSlot] = _buildLabelAndUnitSlots(theme, spec);
  const tickSlots = _buildRangeTickSlots(theme, spec);
  return [labelSlot, ...tickSlots, unitSlot, valueSlot].map((slot) => {
    return finalizeRehearsalSlot({
      context,
      baseSlot: slot,
      isVisible: spec.isVisible,
      includeShapeNeighbor: true,
    });
  });
}
