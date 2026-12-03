import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  getStockRawSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  MINIMUM_COUNT_ITEM,
  getMinimumCountThemeMetrics,
  getMinimumCountTimelineFromTheme,
} from "../MinimumCountMapSuppressionTextGeometry";
import { clearMinimumCountStaticSlots } from "./clearMinimumCountStaticSlots";
import { getMinimumCountCellSlots } from "./getMinimumCountCellSlots";
import { getMinimumCountClearanceRelations } from "./getMinimumCountClearanceRelations";
import {
  clearMinimumCountReleasedSlots,
  getMinimumCountReleasedBaseSlots,
} from "./getMinimumCountReleasedSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../MinimumCountMapSuppression.schema";

function _createBannerCopySlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  return [
    getStockLabelSlot(
      theme,
      MINIMUM_COUNT_ITEM,
      ["copy", "context"],
      input.copy.context,
      40,
      34,
      880,
      16,
      2,
    ),
    getStockLabelSlot(
      theme,
      MINIMUM_COUNT_ITEM,
      ["copy", "before"],
      input.copy.before,
      40,
      78,
      400,
      14,
      3,
    ),
    getStockLabelSlot(
      theme,
      MINIMUM_COUNT_ITEM,
      ["copy", "after"],
      input.copy.after,
      550,
      78,
      370,
      14,
      3,
    ),
  ];
}

function _createSectionHeadingSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  return [
    getStockLabelSlot(
      theme,
      MINIMUM_COUNT_ITEM,
      ["labels", "local"],
      input.labels.local,
      40,
      130,
      390,
      12,
      3,
    ),
    getStockLabelSlot(
      theme,
      MINIMUM_COUNT_ITEM,
      ["labels", "public"],
      input.labels.public,
      550,
      130,
      370,
      12,
      3,
    ),
  ];
}

function _createLegendSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  const entries = [
    { key: "suppressed" as const, x: 40, width: 280 },
    { key: "zero" as const, x: 350, width: 260 },
    { key: "missing" as const, x: 660, width: 260 },
  ];
  return entries.map((entry) => {
    return getStockLabelSlot(
      theme,
      MINIMUM_COUNT_ITEM,
      ["labels", entry.key],
      input.labels[entry.key],
      entry.x,
      520,
      entry.width,
      14,
      3,
    );
  });
}

function _createMinimumThresholdSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): SingleLineTextSlot {
  const body = theme.semantic.text.graphic.body;
  const hasEffect =
    (body.textShadow?.alpha ?? 0) > 0 || (body.glow?.opacity ?? 0) > 0;
  return getStockRawSlot(theme, {
    item: MINIMUM_COUNT_ITEM,
    slotId: "minimum",
    fieldPath: ["minimum"],
    roleName: "body",
    text: `≥${input.minimum}`,
    x: 480,
    y: 300,
    width: 115,
    anchor: "middle",
    availableBounds: STOCK_TEXT_CANVAS,
    ...(hasEffect
      ? {
          unsupportedGeometry: "text-effect" as const,
          unsupportedGeometryField: "text.graphic.body",
        }
      : {}),
  });
}

/**
 * Declares every banner, legend, threshold, local cell, public tile, and
 * traveling released count slot for `minimum-count-map-suppression`.
 */
export function getMinimumCountTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const metrics = getMinimumCountThemeMetrics(theme);
  const timeline = getMinimumCountTimelineFromTheme(input, theme);
  const baseStaticSlots: TextSlot[] = [
    ..._createBannerCopySlots(input, theme),
    ..._createSectionHeadingSlots(input, theme),
    ..._createLegendSlots(input, theme),
    _createMinimumThresholdSlot(input, theme),
    ...getMinimumCountCellSlots(input, theme),
  ];
  const baseReleasedSlots = getMinimumCountReleasedBaseSlots(input, theme);
  const textCleared = withStockTextClearance(
    [...baseStaticSlots, ...baseReleasedSlots],
    getMinimumCountClearanceRelations(input),
  );
  const staticCount = baseStaticSlots.length;
  const clearedStatic = clearMinimumCountStaticSlots({
    input,
    theme,
    metrics,
    timeline,
    slots: textCleared.slice(0, staticCount),
  });
  const clearedReleased = clearMinimumCountReleasedSlots({
    input,
    theme,
    metrics,
    timeline,
    allSlots: textCleared,
  });
  return [...clearedStatic, ...clearedReleased];
}
