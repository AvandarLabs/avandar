import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  OBSERVATION_GAPS_ITEM,
  createObservationNeighbor,
  getObservationSlotDiagnostic,
  getObservationThemeMetrics,
  getObservationTimelineFromTheme,
} from "../EnvironmentalObservationGapsTextGeometry";
import { makeObservationLayoutFromInput } from "../makeObservationLayoutFromInput";
import { getObservationCaptionSlots } from "./getObservationCaptionSlots";
import { getObservationClearanceRelations } from "./getObservationClearanceRelations";
import { getObservationFooterSlots } from "./getObservationFooterSlots";
import { getObservationOuterObstacles } from "./getObservationObstacleBoxes";
import { getObservationTileSlots } from "./getObservationTileSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../EnvironmentalObservationGaps.schema";

function _getContextSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  const mapDiagnostic = getObservationSlotDiagnostic({
    theme,
    boxNeighbor: createObservationNeighbor("tile.cells", "sketch.box"),
    shapeNeighbor: createObservationNeighbor("tile.cloud", "sketch.shape"),
    motionNeighbor: createObservationNeighbor(
      "tile.cloud",
      "motion.travel.easing",
    ),
  });
  const specs = [
    {
      path: ["metric", "label"],
      text: input.metric.label,
      x: 32,
      y: 27,
      w: 300,
    },
    {
      path: ["metric", "unit"],
      text: input.metric.unit,
      x: 350,
      y: 27,
      w: 150,
    },
    {
      path: ["metric", "periodLabel"],
      text: input.metric.periodLabel,
      x: 520,
      y: 27,
      w: 408,
    },
    { path: ["copy", "map"], text: input.copy.map, x: 270, y: 83, w: 650 },
  ];
  return specs.map((spec, index) => {
    const baseSlot = getStockLabelSlot(
      theme,
      OBSERVATION_GAPS_ITEM,
      spec.path,
      spec.text,
      spec.x,
      spec.y,
      spec.w,
      12,
      3,
    );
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
      ...(index === 3 ? mapDiagnostic : undefined),
    };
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
 * Declares context, cell, point-check, decision, and optional coverage text
 * slots for `environmental-observation-gaps`.
 */
export function getEnvironmentalObservationTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const layout = makeObservationLayoutFromInput(input);
  const timeline = getObservationTimelineFromTheme(input, theme);
  const metrics = getObservationThemeMetrics(theme);
  const outerObstacles = getObservationOuterObstacles(input, timeline, metrics);
  const slots = [
    ..._getContextSlots(input, theme, outerObstacles),
    ...getObservationCaptionSlots(input, theme, outerObstacles),
    ...getObservationFooterSlots(input, theme, outerObstacles),
    ...getObservationTileSlots({ input, layout, theme, timeline, metrics }),
  ];
  return withStockTextClearance(
    slots,
    getObservationClearanceRelations(input, layout),
  ).map(_clampClearedSlot);
}
