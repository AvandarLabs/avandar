import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import { PANEL_CORNER } from "../cacheReuseShape";
import {
  BOX_HALF_STROKE,
  CACHE_PANEL_HEIGHT,
  CACHE_PANEL_WIDTH,
  CACHE_PANEL_X,
  CACHE_PANEL_Y,
  CACHE_REUSE_ITEM,
  createCacheNeighbor,
  getCachePanelBounds,
  getCacheSlotDiagnostic,
  getCacheStrokeHalf,
  REQUESTER_HEIGHT,
  REQUESTER_WIDTH,
  REQUESTER_X,
  REQUESTER_Y,
  STORED_RULE_Y,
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
  bottomY?: number;
};

type RequesterStoredOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

function _buildRequesterLabelSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  panelRect: Readonly<PanelRect>,
): WrappedTextSlot {
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      CACHE_REUSE_ITEM,
      ["systemLabels", "requester"],
      input.systemLabels.requester,
      60,
      215,
      260,
      18,
      3,
    ),
    ...getCacheSlotDiagnostic({
      theme,
      boxNeighbor: createCacheNeighbor("requester.panel", "sketch.box"),
      motionNeighbor: createCacheNeighbor("cache.scene", "motion.reveal"),
      includeReveal: true,
    }),
  };
  return {
    ...base,
    availableBounds: getCachePanelBounds({ slot: base, ...panelRect }),
  };
}

function _buildRequesterKeySlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  panelRect: Readonly<PanelRect>,
): SingleLineTextSlot {
  const base = getLiteralDataTextSlot({
    theme,
    item: CACHE_REUSE_ITEM,
    slotId: "request.key.requester",
    fieldPath: ["request", "key"],
    text: input.request.key,
    x: 60,
    y: 320,
    width: 260,
  });
  return {
    ...base,
    availableBounds: getCachePanelBounds({ slot: base, ...panelRect }),
    ...getCacheSlotDiagnostic({
      theme,
      boxNeighbor: createCacheNeighbor("requester.panel", "sketch.box"),
      motionNeighbor: createCacheNeighbor("cache.scene", "motion.reveal"),
      includeReveal: true,
    }),
  };
}

function _buildCacheHeaderSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      theme,
      CACHE_REUSE_ITEM,
      ["systemLabels", "cache"],
      input.systemLabels.cache,
      430,
      155,
      470,
      18,
      2,
    ),
    availableBounds: {
      x: 0,
      y: 0,
      width: STOCK_TEXT_CANVAS.width,
      height: CACHE_PANEL_Y - BOX_HALF_STROKE,
    },
    ...getCacheSlotDiagnostic({
      theme,
      boxNeighbor: createCacheNeighbor("cache.panel", "sketch.box"),
      motionNeighbor: createCacheNeighbor("cache.scene", "motion.reveal"),
      includeReveal: true,
    }),
  };
}

function _buildStoredLiteralSlot(
  theme: ResolvedVideoTheme,
  panelRect: Readonly<PanelRect>,
  spec: Readonly<{
    slotId: string;
    fieldPath: readonly [string, string];
    text: string;
    y: number;
  }>,
): SingleLineTextSlot {
  const base = getLiteralDataTextSlot({
    theme,
    item: CACHE_REUSE_ITEM,
    slotId: spec.slotId,
    fieldPath: spec.fieldPath,
    text: spec.text,
    x: 430,
    y: spec.y,
    width: 470,
  });
  return {
    ...base,
    availableBounds: getCachePanelBounds({ slot: base, ...panelRect }),
    ...getCacheSlotDiagnostic({
      theme,
      boxNeighbor: createCacheNeighbor("cache.panel", "sketch.box"),
      shapeNeighbor: createCacheNeighbor("stored.rule", "sketch.shape"),
      motionNeighbor: createCacheNeighbor("stored.entry", "motion.reveal"),
      includeReveal: true,
    }),
  };
}

function _buildStoredLabelSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  panelRect: Readonly<PanelRect>,
): WrappedTextSlot {
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      CACHE_REUSE_ITEM,
      ["result", "label"],
      input.result.label,
      430,
      275,
      450,
      16,
      2,
    ),
    slotId: "result.label.stored",
    ...getCacheSlotDiagnostic({
      theme,
      boxNeighbor: createCacheNeighbor("cache.panel", "sketch.box"),
      shapeNeighbor: createCacheNeighbor("stored.rule", "sketch.shape"),
      motionNeighbor: createCacheNeighbor("stored.entry", "motion.reveal"),
      includeReveal: true,
    }),
  };
  return {
    ...base,
    availableBounds: getCachePanelBounds({ slot: base, ...panelRect }),
  };
}

/**
 * Declares requester panel, cache header, and stored entry text slots for
 * `getCacheReuseTextSlots`.
 */
export function getCacheStoredAndRequesterSlots({
  input,
  theme,
}: Readonly<RequesterStoredOptions>): TextSlot[] {
  const cornerRadius = PANEL_CORNER * theme.semantic.corner.scale;
  const requesterRect: PanelRect = {
    x: REQUESTER_X,
    y: REQUESTER_Y,
    width: REQUESTER_WIDTH,
    height: REQUESTER_HEIGHT,
    strokeHalf: BOX_HALF_STROKE,
    cornerRadius,
  };
  const cacheRect: PanelRect = {
    x: CACHE_PANEL_X,
    y: CACHE_PANEL_Y,
    width: CACHE_PANEL_WIDTH,
    height: CACHE_PANEL_HEIGHT,
    strokeHalf: BOX_HALF_STROKE,
    cornerRadius,
    bottomY: STORED_RULE_Y - getCacheStrokeHalf(theme, "emphasis"),
  };
  return [
    _buildRequesterLabelSlot(input, theme, requesterRect),
    _buildRequesterKeySlot(input, theme, requesterRect),
    _buildCacheHeaderSlot(input, theme),
    _buildStoredLiteralSlot(theme, cacheRect, {
      slotId: "request.key.stored",
      fieldPath: ["request", "key"],
      text: input.request.key,
      y: 245,
    }),
    _buildStoredLabelSlot(input, theme, cacheRect),
    ...(input.showStoredValue
      ? [
          _buildStoredLiteralSlot(theme, cacheRect, {
            slotId: "result.value.stored",
            fieldPath: ["result", "value"],
            text: input.result.value,
            y: 325,
          }),
        ]
      : []),
  ];
}
