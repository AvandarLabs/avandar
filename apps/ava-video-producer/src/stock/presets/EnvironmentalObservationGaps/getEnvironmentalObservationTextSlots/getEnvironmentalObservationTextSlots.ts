import {
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  OBSERVATION_GAPS_ITEM,
  getObservationThemeMetrics,
  getObservationTimelineFromTheme,
} from "../EnvironmentalObservationGapsTextGeometry";
import { makeObservationLayoutFromInput } from "../makeObservationLayoutFromInput";
import { clearObservationTextSlots } from "./clearObservationTextSlots";
import { getObservationCaptionSlots } from "./getObservationCaptionSlots";
import { getObservationClearanceRelations } from "./getObservationClearanceRelations";
import { getObservationFooterSlots } from "./getObservationFooterSlots";
import {
  getObservationOuterObstacles,
  getObservationTileInnerObstacles,
} from "./getObservationObstacleBoxes";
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
): WrappedTextSlot[] {
  const specs = [
    {
      path: ["metric", "label"],
      text: input.metric.label,
      x: 32,
      y: 27,
      width: 300,
    },
    {
      path: ["metric", "unit"],
      text: input.metric.unit,
      x: 350,
      y: 27,
      width: 150,
    },
    {
      path: ["metric", "periodLabel"],
      text: input.metric.periodLabel,
      x: 520,
      y: 27,
      width: 408,
    },
    { path: ["copy", "map"], text: input.copy.map, x: 270, y: 83, width: 650 },
  ];
  return specs.map((spec) => {
    return getStockLabelSlot(
      theme,
      OBSERVATION_GAPS_ITEM,
      spec.path,
      spec.text,
      spec.x,
      spec.y,
      spec.width,
      12,
      3,
    );
  });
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
  const tileObstacles = getObservationTileInnerObstacles(
    layout.checks,
    timeline,
    metrics,
  );
  const baseSlots = [
    ..._getContextSlots(input, theme),
    ...getObservationCaptionSlots(input, theme),
    ...getObservationFooterSlots(input, theme),
    ...getObservationTileSlots({ layout, theme, timeline }),
  ];
  const clearedByText = withStockTextClearance(
    baseSlots,
    getObservationClearanceRelations(input, layout),
  );
  return clearObservationTextSlots({
    slots: clearedByText,
    theme,
    outerObstacles,
    tileObstacles,
  });
}
