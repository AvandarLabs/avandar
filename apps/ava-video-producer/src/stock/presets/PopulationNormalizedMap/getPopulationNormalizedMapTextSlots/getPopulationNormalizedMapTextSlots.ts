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
  type PopulationMotionKind,
  type PopulationObstacle,
  type PopulationSlotDiagnostic,
  type PopulationThemeMetrics,
} from "../PopulationNormalizedMapTextGeometry";
import {
  clearPopulationObstacleBands,
  doesPopulationCategoryContribute,
} from "./clearPopulationObstacleBands";
import { getPopulationClearanceRelations } from "./getPopulationClearanceRelations";
import { getPopulationObstacleBoxes } from "./getPopulationObstacleBoxes";
import {
  getPopulationSlotSpecs,
  type PopulationSlotSpec,
} from "./getPopulationSlotSpecs";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../PopulationNormalizedMap.schema";

type PopulationClearContext = Readonly<{
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  timeline: readonly PopulationFramePose[];
  metrics: Readonly<PopulationThemeMetrics>;
}>;

type PopulationDiagContext = Readonly<{
  slot: WrappedTextSlot;
  spec: Readonly<PopulationSlotSpec>;
  theme: ResolvedVideoTheme;
  bands: readonly StockSlotLineBox[];
  baseRect: StockTextRectangle;
  allRect: StockTextRectangle;
  obstacles: readonly PopulationObstacle[];
}>;

const MOTION_KINDS: readonly PopulationMotionKind[] = [
  "travel",
  "entrance",
  "reveal",
];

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

function _isBlankEnvelopeSlot(slot: WrappedTextSlot): boolean {
  const texts = [slot.text, ...(slot.envelopeTexts ?? [])];
  return texts.every((text) => {
    return text.trim().length === 0;
  });
}

function _matchesCategory(
  context: PopulationDiagContext,
  predicate: (item: PopulationObstacle) => boolean,
): boolean {
  return doesPopulationCategoryContribute(
    context.baseRect,
    context.allRect,
    clearPopulationObstacleBands(
      context.bands,
      context.baseRect,
      context.obstacles.filter(predicate),
    ),
  );
}

function _getSlotDiagnostic(
  context: PopulationDiagContext,
): PopulationSlotDiagnostic | undefined {
  const { slot, spec, theme } = context;
  const hasShape =
    theme.semantic.sketch.shape.roughness > 0 &&
    _matchesCategory(context, (item) => {
      return item.kind === "shape";
    });
  const activeMotions = MOTION_KINDS.filter((kind) => {
    return _matchesCategory(context, (item) => {
      return item.motions.some((motion) => {
        return motion === kind;
      });
    });
  });
  const motionKinds = [...new Set([...spec.ownMotions, ...activeMotions])];
  return getPopulationSlotDiagnostic({
    theme,
    shapeNeighbor: hasShape
      ? createPopulationNeighbor(slot.slotId, "sketch.shape")
      : undefined,
    motionKinds,
    motionNeighbor:
      motionKinds.length > 0
        ? createPopulationNeighbor(
            slot.slotId,
            `motion.${motionKinds[0]}.easing`,
          )
        : undefined,
  });
}

function _clearOneSlot(
  slot: WrappedTextSlot,
  spec: Readonly<PopulationSlotSpec>,
  context: PopulationClearContext,
): WrappedTextSlot {
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  if (_isBlankEnvelopeSlot(slot)) {
    return {
      ...slot,
      availableBounds: getIntersectedStockBounds(baseRect, baseRect),
    };
  }
  const bands = _getAllEnvelopeBands(slot);
  const obstacles = getPopulationObstacleBoxes({
    input: context.input,
    timeline: context.timeline,
    metrics: context.metrics,
    isVisibleAtFrame: spec.isVisibleAtFrame,
  });
  const allRect = clearPopulationObstacleBands(bands, baseRect, obstacles);
  return {
    ...slot,
    availableBounds: getIntersectedStockBounds(allRect, allRect),
    ..._getSlotDiagnostic({
      slot,
      spec,
      theme: context.theme,
      bands,
      baseRect,
      allRect,
      obstacles,
    }),
  };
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
  const context: PopulationClearContext = {
    input,
    theme,
    timeline: getPopulationTimelineFromTheme(theme),
    metrics: getPopulationThemeMetrics(theme),
  };
  const specs = getPopulationSlotSpecs(input);
  const baseSlots: WrappedTextSlot[] = specs.map((spec) => {
    return {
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
  });
  return withStockTextClearance(
    baseSlots,
    getPopulationClearanceRelations(input),
  ).map((slot, index) => {
    return _clearOneSlot(slot as WrappedTextSlot, specs[index], context);
  });
}
