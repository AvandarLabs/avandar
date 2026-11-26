import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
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
  type PublicWorksThemeMetrics,
} from "../PublicWorksMeasurementCheckTextGeometry";
import { getPublicWorksClearanceRelations } from "./getPublicWorksClearanceRelations";
import { getPublicWorksObstacleBoxes } from "./getPublicWorksObstacleBoxes";
import {
  getPublicWorksSlotSpecs,
  type PublicWorksSlotSpec,
} from "./getPublicWorksSlotSpecs";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../PublicWorksMeasurementCheck.schema";

type PublicWorksBuildContext = {
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  timeline: readonly PublicWorksFramePose[];
  metrics: Readonly<PublicWorksThemeMetrics>;
};

function _buildClearedSlot(
  context: Readonly<PublicWorksBuildContext>,
  spec: Readonly<PublicWorksSlotSpec>,
): WrappedTextSlot {
  const { input, theme, timeline, metrics } = context;
  const baseSlot = getStockLabelSlot(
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
  const obstacles = getPublicWorksObstacleBoxes({
    input,
    timeline,
    metrics,
    onlyDifferenceVisible: spec.onlyDifferenceVisible,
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
    ...getPublicWorksSlotDiagnostic({
      theme,
      boxNeighbor: spec.hasBoxNeighbor
        ? createPublicWorksNeighbor("structure.outline", "sketch.box")
        : undefined,
      shapeNeighbor: spec.hasShapeNeighbor
        ? createPublicWorksNeighbor("observer.leaders", "sketch.shape")
        : undefined,
      motionNeighbor: createPublicWorksNeighbor(
        "measurement.motion",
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
  const context: PublicWorksBuildContext = {
    input,
    theme,
    timeline: getPublicWorksTimelineFromTheme(input, theme),
    metrics: getPublicWorksThemeMetrics(theme),
  };
  const slots = getPublicWorksSlotSpecs(input).map((spec) => {
    return _buildClearedSlot(context, spec);
  });
  return withStockTextClearance(
    slots,
    getPublicWorksClearanceRelations(input),
  ).map(_clampClearedSlot);
}
