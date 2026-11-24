import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import { PANEL_CORNER } from "../cacheReuseShape";
import {
  BOX_HALF_STROKE,
  CACHE_REUSE_ITEM,
  createCacheNeighbor,
  getCachePanelBounds,
  getCacheSlotDiagnostic,
  getCacheStrokeHalf,
  ORIGIN_HEIGHT,
  ORIGIN_WIDTH,
  ORIGIN_X,
  ORIGIN_Y,
  RESPONSE_DIVIDER_Y,
} from "../CacheReuseTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../CacheReuse.schema";

type PanelRect = {
  x: number;
  y: number;
  width: number;
  height: number;
  strokeHalf: number;
  cornerRadius: number;
};

type OriginResponseOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

function _buildOriginWrappedSlot(
  theme: ResolvedVideoTheme,
  panelRect: Readonly<PanelRect>,
  spec: Readonly<{
    slotId: string;
    fieldPath: readonly [string, string];
    text: string;
    y: number;
    fontSize: 16 | 18;
    maxLines: number;
  }>,
): WrappedTextSlot {
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      CACHE_REUSE_ITEM,
      spec.fieldPath,
      spec.text,
      430,
      spec.y,
      470,
      spec.fontSize,
      spec.maxLines,
    ),
    slotId: spec.slotId,
    ...getCacheSlotDiagnostic({
      theme,
      boxNeighbor: createCacheNeighbor("origin.panel", "sketch.box"),
      motionNeighbor: createCacheNeighbor("cache.scene", "motion.reveal"),
      includeReveal: true,
    }),
  };
  return {
    ...base,
    availableBounds: getCachePanelBounds({ slot: base, ...panelRect }),
  };
}

function _buildOriginValueSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  panelRect: Readonly<PanelRect>,
): SingleLineTextSlot {
  const base = getLiteralDataTextSlot({
    theme,
    item: CACHE_REUSE_ITEM,
    slotId: "result.value.origin",
    fieldPath: ["result", "value"],
    text: input.result.value,
    x: 430,
    y: 480,
    width: 470,
  });
  return {
    ...base,
    availableBounds: getCachePanelBounds({ slot: base, ...panelRect }),
    ...getCacheSlotDiagnostic({
      theme,
      boxNeighbor: createCacheNeighbor("origin.panel", "sketch.box"),
      motionNeighbor: createCacheNeighbor("cache.scene", "motion.reveal"),
      includeReveal: true,
    }),
  };
}

function _buildResponseLabelSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  const top = RESPONSE_DIVIDER_Y + BOX_HALF_STROKE;
  return {
    ...getStockLabelSlot(
      theme,
      CACHE_REUSE_ITEM,
      ["result", "label"],
      input.result.label,
      40,
      545,
      400,
      16,
      2,
    ),
    slotId: "result.label.response",
    availableBounds: {
      x: 0,
      y: top,
      width: STOCK_TEXT_CANVAS.width,
      height: Math.max(0.01, STOCK_TEXT_CANVAS.height - top),
    },
    ...getCacheSlotDiagnostic({
      theme,
      shapeNeighbor: createCacheNeighbor("response.divider", "sketch.shape"),
      motionNeighbor: createCacheNeighbor("response.reveal", "motion.reveal"),
      includeReveal: true,
    }),
  };
}

function _buildResponseValueSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): SingleLineTextSlot {
  const top = RESPONSE_DIVIDER_Y + BOX_HALF_STROKE;
  return {
    ...getLiteralDataTextSlot({
      theme,
      item: CACHE_REUSE_ITEM,
      slotId: "result.value.response",
      fieldPath: ["result", "value"],
      text: input.result.value,
      x: 500,
      y: 560,
      width: 460,
    }),
    availableBounds: {
      x: 0,
      y: top,
      width: STOCK_TEXT_CANVAS.width,
      height: Math.max(0.01, STOCK_TEXT_CANVAS.height - top),
    },
    ...getCacheSlotDiagnostic({
      theme,
      shapeNeighbor: createCacheNeighbor("response.divider", "sketch.shape"),
      motionNeighbor: createCacheNeighbor("response.reveal", "motion.reveal"),
      includeReveal: true,
    }),
  };
}

/**
 * Declares origin panel and delivered response text slots for
 * `getCacheReuseTextSlots`.
 */
export function getCacheOriginAndResponseSlots({
  input,
  theme,
}: Readonly<OriginResponseOptions>): TextSlot[] {
  const originRect: PanelRect = {
    x: ORIGIN_X,
    y: ORIGIN_Y,
    width: ORIGIN_WIDTH,
    height: ORIGIN_HEIGHT,
    strokeHalf: getCacheStrokeHalf(theme, "default"),
    cornerRadius: PANEL_CORNER * theme.semantic.corner.scale,
  };
  return [
    _buildOriginWrappedSlot(theme, originRect, {
      slotId: "systemLabels.origin",
      fieldPath: ["systemLabels", "origin"],
      text: input.systemLabels.origin,
      y: 393,
      fontSize: 18,
      maxLines: 2,
    }),
    _buildOriginWrappedSlot(theme, originRect, {
      slotId: "result.label.origin",
      fieldPath: ["result", "label"],
      text: input.result.label,
      y: 440,
      fontSize: 16,
      maxLines: 1,
    }),
    _buildOriginValueSlot(input, theme, originRect),
    _buildResponseLabelSlot(input, theme),
    _buildResponseValueSlot(input, theme),
  ];
}
