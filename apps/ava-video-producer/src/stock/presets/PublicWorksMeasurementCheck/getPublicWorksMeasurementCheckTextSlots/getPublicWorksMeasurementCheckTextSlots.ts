import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  PUBLIC_WORKS_ITEM,
  createPublicWorksNeighbor,
  getPublicWorksSlotDiagnostic,
  getPublicWorksThemeMetrics,
  getPublicWorksTimelineFromTheme,
  type PublicWorksFramePose,
  type PublicWorksMotionKind,
  type PublicWorksObstacle,
  type PublicWorksSlotDiagnostic,
  type PublicWorksThemeMetrics,
} from "../PublicWorksMeasurementCheckTextGeometry";
import {
  clearPublicWorksObstacleBands,
  doesPublicWorksCategoryContribute,
} from "./clearPublicWorksObstacleBands";
import { getPublicWorksClearanceRelations } from "./getPublicWorksClearanceRelations";
import { getPublicWorksObstacleBoxes } from "./getPublicWorksObstacleBoxes";
import {
  getPublicWorksSlotSpecs,
  type PublicWorksSlotSpec,
} from "./getPublicWorksSlotSpecs";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../PublicWorksMeasurementCheck.schema";

type PublicWorksClearContext = Readonly<{
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  timeline: readonly PublicWorksFramePose[];
  metrics: Readonly<PublicWorksThemeMetrics>;
}>;

type PublicWorksDiagContext = Readonly<{
  slot: WrappedTextSlot;
  spec: Readonly<PublicWorksSlotSpec>;
  theme: ResolvedVideoTheme;
  bands: ReturnType<typeof getStockSlotLineBounds>;
  baseRect: StockTextRectangle;
  allRect: StockTextRectangle;
  obstacles: readonly PublicWorksObstacle[];
}>;

const MOTION_KINDS: readonly PublicWorksMotionKind[] = ["travel", "reveal"];

function _matchesCategory(
  context: PublicWorksDiagContext,
  predicate: (item: PublicWorksObstacle) => boolean,
): boolean {
  return doesPublicWorksCategoryContribute(
    context.baseRect,
    context.allRect,
    clearPublicWorksObstacleBands(
      context.bands,
      context.baseRect,
      context.obstacles.filter(predicate),
    ),
  );
}

function _getSlotDiagnostic(
  context: PublicWorksDiagContext,
): PublicWorksSlotDiagnostic | undefined {
  const { slot, spec, theme } = context;
  const hasBox =
    theme.semantic.sketch.box.roughness > 0 &&
    _matchesCategory(context, (item) => {
      return item.kind === "box";
    });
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
  return getPublicWorksSlotDiagnostic({
    theme,
    boxNeighbor: hasBox
      ? createPublicWorksNeighbor(slot.slotId, "sketch.box")
      : undefined,
    shapeNeighbor: hasShape
      ? createPublicWorksNeighbor(slot.slotId, "sketch.shape")
      : undefined,
    motionKinds,
    motionNeighbor:
      motionKinds.length > 0
        ? createPublicWorksNeighbor(
            slot.slotId,
            `motion.${motionKinds[0]}.easing`,
          )
        : undefined,
  });
}

function _clearOneSlot(
  slot: WrappedTextSlot,
  spec: Readonly<PublicWorksSlotSpec>,
  context: PublicWorksClearContext,
): WrappedTextSlot {
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  if (slot.text.trim().length === 0) {
    return {
      ...slot,
      availableBounds: getIntersectedStockBounds(baseRect, baseRect),
    };
  }
  const bands = getStockSlotLineBounds(slot);
  const obstacles = getPublicWorksObstacleBoxes({
    input: context.input,
    timeline: context.timeline,
    metrics: context.metrics,
    onlyDifferenceVisible: spec.onlyDifferenceVisible,
  });
  const allRect = clearPublicWorksObstacleBands(bands, baseRect, obstacles);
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
 * Declares specification, observation, observer, and optional difference text
 * slots for `public-works-measurement-check` across all 180 frames.
 */
export function getPublicWorksMeasurementCheckTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const context: PublicWorksClearContext = {
    input,
    theme,
    timeline: getPublicWorksTimelineFromTheme(input, theme),
    metrics: getPublicWorksThemeMetrics(theme),
  };
  const specs = getPublicWorksSlotSpecs(input);
  const baseSlots = specs.map((spec) => {
    return getStockLabelSlot(
      theme,
      PUBLIC_WORKS_ITEM,
      spec.fieldPath,
      spec.text,
      spec.x,
      spec.y,
      spec.width,
      spec.fontSize,
      spec.maxLines,
    );
  });
  return withStockTextClearance(
    baseSlots,
    getPublicWorksClearanceRelations(input),
  ).map((slot, index) => {
    return _clearOneSlot(slot as WrappedTextSlot, specs[index], context);
  });
}
