import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  getStockSlotLineBounds,
  type StockSlotLineBox,
} from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  POPULATION_MAP_ITEM,
  createPopulationNeighbor,
  getPopulationSlotDiagnostic,
  getPopulationThemeMetrics,
  getPopulationTimelineFromTheme,
  type PopulationFramePose,
  type PopulationThemeMetrics,
} from "../PopulationNormalizedMapTextGeometry";
import { getPopulationClearanceRelations } from "./getPopulationClearanceRelations";
import { getPopulationObstacleBoxes } from "./getPopulationObstacleBoxes";
import {
  getPopulationSlotSpecs,
  type PopulationSlotSpec,
} from "./getPopulationSlotSpecs";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../PopulationNormalizedMap.schema";

type PopulationBuildContext = {
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  timeline: readonly PopulationFramePose[];
  metrics: Readonly<PopulationThemeMetrics>;
};

function _getAllEnvelopeBands(slot: WrappedTextSlot): StockSlotLineBox[] {
  const texts = [slot.text, ...(slot.envelopeTexts ?? [])];
  return texts.flatMap((text) => {
    return getStockSlotLineBounds({
      ...slot,
      text,
      envelopeTexts: undefined,
    });
  });
}

function _buildClearedSlot(
  context: Readonly<PopulationBuildContext>,
  spec: Readonly<PopulationSlotSpec>,
): WrappedTextSlot {
  const { input, theme, timeline, metrics } = context;
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      POPULATION_MAP_ITEM,
      spec.fieldPath,
      spec.text,
      spec.x,
      spec.y,
      spec.width,
      spec.fontSize,
      spec.maxLines,
    ),
    slotId: spec.slotId,
    ...(spec.envelopeTexts ? { envelopeTexts: spec.envelopeTexts } : {}),
  };
  const obstacles = getPopulationObstacleBoxes({
    input,
    timeline,
    metrics,
    isVisibleAtFrame: spec.isVisibleAtFrame,
  });
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: _getAllEnvelopeBands(baseSlot),
      initial: {
        left: STOCK_TEXT_CANVAS.x,
        top: STOCK_TEXT_CANVAS.y,
        right: STOCK_TEXT_CANVAS.width,
        bottom: STOCK_TEXT_CANVAS.height,
      },
      obstacles,
    }),
    ...getPopulationSlotDiagnostic({
      theme,
      shapeNeighbor: spec.hasShapeNeighbor
        ? createPopulationNeighbor("map.shapes", "sketch.shape")
        : undefined,
      motionNeighbor: createPopulationNeighbor(
        "map.motion",
        "motion.travel.easing",
      ),
    }),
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
 * Declares legend, range, rate-base, and per-zone fraction text slots for
 * `population-normalized-map`, preserving frame-invariant envelopes across
 * count and normalized views.
 */
export function getPopulationNormalizedMapTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const context: PopulationBuildContext = {
    input,
    theme,
    timeline: getPopulationTimelineFromTheme(theme),
    metrics: getPopulationThemeMetrics(theme),
  };
  const slots = getPopulationSlotSpecs(input).map((spec) => {
    return _buildClearedSlot(context, spec);
  });
  return withStockTextClearance(
    slots,
    getPopulationClearanceRelations(input),
  ).map(_clampClearedSlot);
}
