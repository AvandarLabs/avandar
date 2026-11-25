import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  CACHE_HEADER_HEIGHT,
  CACHE_ROW_HEIGHT,
  CACHE_TABLE_TOP,
  createCacheNeighbor,
  doesCacheSlotHitAnyPort,
  getCachePortIntrusionBottom,
  getCacheSlotDiagnostic,
  getCacheSlotHorizontalSpans,
  getFirstRequestPortIndices,
  QUERY_CACHE_ITEM,
  SET_NOTATION_STATES,
  type CacheColumnLayout,
  type CacheThemeMetrics,
} from "../QueryColumnCacheGrowthTextGeometry";
import { getCacheRequestCardSlots } from "./getCacheRequestCardSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../QueryColumnCacheGrowth.schema";

function _getNativeLabelRole(
  theme: ResolvedVideoTheme,
): ResolvedVideoTheme["semantic"]["text"]["graphic"]["label"] {
  return {
    ...theme.semantic.text.graphic.label,
    fontStyle: undefined,
    letterSpacing: undefined,
    textTransform: undefined,
    fontVariantNumeric: undefined,
    strokeWidth: undefined,
    alpha: 1,
  };
}

function _getTopBandBottom(
  slot: TextSlot,
  portIndices: readonly number[],
  metrics: CacheThemeMetrics,
): number {
  const cardTop = 54 - metrics.cardHalf;
  const spans = getCacheSlotHorizontalSpans(slot);
  const portTop = doesCacheSlotHitAnyPort(spans, portIndices, metrics)
    ? 252 - (metrics.portRadius + metrics.routeHalf)
    : cardTop;
  return Math.max(0.01, Math.min(cardTop, portTop));
}

function _buildSetNotationSlot(
  input: Readonly<Input>,
  portIndices: readonly number[],
  theme: ResolvedVideoTheme,
  metrics: CacheThemeMetrics,
): SingleLineTextSlot[] {
  if (!input.showSetNotation) {
    return [];
  }
  const role = _getNativeLabelRole(theme);
  const base: SingleLineTextSlot = {
    item: QUERY_CACHE_ITEM,
    slotId: "setNotation",
    fieldPath: ["showSetNotation"],
    tokenPath: "text.graphic.label",
    text: SET_NOTATION_STATES[0],
    envelopeTexts: [...SET_NOTATION_STATES],
    role,
    fontSize: role.fontSize,
    x: 60,
    y: 32,
    width: STOCK_TEXT_CANVAS.width - 60,
    policy: "single-line",
    classicValidation: { policy: "unbounded" },
  };
  const topBottom = _getTopBandBottom(base, portIndices, metrics);
  return [
    {
      ...base,
      availableBounds: { ...STOCK_TEXT_CANVAS, height: topBottom },
      ...getCacheSlotDiagnostic({
        theme,
        boxNeighbor: createCacheNeighbor("requests.0.card", "sketch.box"),
        shapeNeighbor: createCacheNeighbor("requested.ports", "sketch.shape"),
      }),
    },
  ];
}

function _buildContextCopySlot(
  input: Readonly<Input>,
  rowCount: number,
  portIndices: readonly number[],
  theme: ResolvedVideoTheme,
  metrics: CacheThemeMetrics,
): WrappedTextSlot {
  const base = getStockLabelSlot(
    theme,
    QUERY_CACHE_ITEM,
    ["copy", "context"],
    input.copy.context,
    60,
    580,
    840,
    14,
    1,
  );
  const tableBottom =
    CACHE_TABLE_TOP +
    CACHE_HEADER_HEIGHT +
    rowCount * CACHE_ROW_HEIGHT +
    Math.max(metrics.tableHalf, metrics.gridHalf);
  const top = Math.max(
    tableBottom,
    getCachePortIntrusionBottom(base, portIndices, metrics),
  );
  return {
    ...base,
    availableBounds: {
      x: 0,
      y: top,
      width: STOCK_TEXT_CANVAS.width,
      height: Math.max(0.01, STOCK_TEXT_CANVAS.height - top),
    },
    ...getCacheSlotDiagnostic({
      theme,
      boxNeighbor: createCacheNeighbor("table.frame", "sketch.box"),
      shapeNeighbor: createCacheNeighbor("requested.ports", "sketch.shape"),
    }),
  };
}

function _buildPhaseCopySlots(
  input: Readonly<Input>,
  portIndices: readonly number[],
  theme: ResolvedVideoTheme,
  metrics: CacheThemeMetrics,
): WrappedTextSlot[] {
  const cardTop = Math.max(0.01, 54 - metrics.cardHalf);
  return (["before", "after"] as const).map((phase) => {
    const base = getStockLabelSlot(
      theme,
      QUERY_CACHE_ITEM,
      ["copy", phase],
      input.copy[phase],
      250,
      30,
      650,
      14,
      2,
    );
    const height =
      phase === "before"
        ? _getTopBandBottom(base, portIndices, metrics)
        : cardTop;
    return {
      ...base,
      availableBounds: { ...STOCK_TEXT_CANVAS, height },
      ...getCacheSlotDiagnostic({
        theme,
        boxNeighbor: createCacheNeighbor("requests.cards", "sketch.box"),
        shapeNeighbor:
          phase === "before"
            ? createCacheNeighbor("requested.ports", "sketch.shape")
            : undefined,
      }),
    };
  });
}

/**
 * Declares copy, set-notation, and request-card slots for
 * `getQueryColumnCacheTextSlots`.
 */
export function getCacheTopAndRequestSlots(
  input: Readonly<Input>,
  layout: Readonly<CacheColumnLayout>,
  theme: ResolvedVideoTheme,
  metrics: CacheThemeMetrics,
): TextSlot[] {
  const portIndices = getFirstRequestPortIndices(input, layout);
  return [
    _buildContextCopySlot(input, layout.rowCount, portIndices, theme, metrics),
    ..._buildPhaseCopySlots(input, portIndices, theme, metrics),
    ..._buildSetNotationSlot(input, portIndices, theme, metrics),
    ...getCacheRequestCardSlots(
      input,
      layout.missingIds.length,
      portIndices,
      theme,
      metrics,
    ),
  ];
}
