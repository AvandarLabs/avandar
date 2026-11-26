import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  getStockRawSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  LOCAL_SHEET_BOX,
  MINIMUM_COUNT_CELL_SIZE,
  MINIMUM_COUNT_ITEM,
  MINIMUM_COUNT_STROKE_HALF,
  createMinimumCountNeighbor,
  getMinimumCountSlotDiagnostic,
  getMinimumCountThemeMetrics,
  getMinimumCountTimelineFromTheme,
  getPublicTileOrigin,
} from "../MinimumCountMapSuppressionTextGeometry";
import { getMinimumCountCellSlots } from "./getMinimumCountCellSlots";
import { getMinimumCountClearanceRelations } from "./getMinimumCountClearanceRelations";
import { getMinimumCountReleasedSlots } from "./getMinimumCountReleasedSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../MinimumCountMapSuppression.schema";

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

function _buildBannerCopySlots(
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

function _buildSectionHeadingSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  const localTop = LOCAL_SHEET_BOX.y - MINIMUM_COUNT_STROKE_HALF;
  const publicTop = 170 - MINIMUM_COUNT_STROKE_HALF;
  return [
    {
      ...getStockLabelSlot(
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
      availableBounds: { ...STOCK_TEXT_CANVAS, height: localTop },
      ...getMinimumCountSlotDiagnostic({
        theme,
        boxNeighbor: createMinimumCountNeighbor("local.sheet", "sketch.box"),
      }),
    },
    {
      ...getStockLabelSlot(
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
      availableBounds: { ...STOCK_TEXT_CANVAS, height: publicTop },
      ...getMinimumCountSlotDiagnostic({
        theme,
        boxNeighbor: createMinimumCountNeighbor("public.tiles", "sketch.box"),
      }),
    },
  ];
}

function _buildLegendSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  const localBottom =
    LOCAL_SHEET_BOX.y + LOCAL_SHEET_BOX.height + MINIMUM_COUNT_STROKE_HALF;
  const lastTile = getPublicTileOrigin(input.cells.length - 1);
  const publicBottom =
    lastTile.y + MINIMUM_COUNT_CELL_SIZE.height + MINIMUM_COUNT_STROKE_HALF;
  const legendTop = Math.max(localBottom, publicBottom);
  const availableBounds: StockTextRectangle = {
    x: STOCK_TEXT_CANVAS.x,
    y: legendTop,
    width: STOCK_TEXT_CANVAS.width,
    height: Math.max(0.01, STOCK_TEXT_CANVAS.height - legendTop),
  };
  const entries = [
    { key: "suppressed" as const, x: 40, width: 280, boxId: "local.sheet" },
    { key: "zero" as const, x: 350, width: 260, boxId: "local.sheet" },
    { key: "missing" as const, x: 660, width: 260, boxId: "public.tiles" },
  ];
  return entries.map((entry) => {
    return {
      ...getStockLabelSlot(
        theme,
        MINIMUM_COUNT_ITEM,
        ["labels", entry.key],
        input.labels[entry.key],
        entry.x,
        520,
        entry.width,
        14,
        3,
      ),
      availableBounds,
      ...getMinimumCountSlotDiagnostic({
        theme,
        boxNeighbor: createMinimumCountNeighbor(entry.boxId, "sketch.box"),
      }),
    };
  });
}

function _buildMinimumThresholdSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): SingleLineTextSlot {
  const leftEdge =
    LOCAL_SHEET_BOX.x + LOCAL_SHEET_BOX.width + MINIMUM_COUNT_STROKE_HALF;
  const availableWidth = 550 - MINIMUM_COUNT_STROKE_HALF - leftEdge;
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
    width: availableWidth,
    anchor: "middle",
    availableBounds: {
      x: leftEdge,
      y: STOCK_TEXT_CANVAS.y,
      width: availableWidth,
      height: STOCK_TEXT_CANVAS.height,
    },
    ...(hasEffect
      ? {
          unsupportedGeometry: "text-effect" as const,
          unsupportedGeometryField: "text.graphic.body",
        }
      : getMinimumCountSlotDiagnostic({
          theme,
          boxNeighbor: createMinimumCountNeighbor("local.sheet", "sketch.box"),
        })),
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
  const staticSlots: TextSlot[] = [
    ..._buildBannerCopySlots(input, theme),
    ..._buildSectionHeadingSlots(input, theme),
    ..._buildLegendSlots(input, theme),
    _buildMinimumThresholdSlot(input, theme),
    ...getMinimumCountCellSlots(input, theme, metrics),
  ];
  const releasedSlots = getMinimumCountReleasedSlots({
    input,
    theme,
    metrics,
    timeline,
    staticSlots,
  });
  return withStockTextClearance(
    [...staticSlots, ...releasedSlots],
    getMinimumCountClearanceRelations(input),
  ).map(_clampClearedSlot);
}
