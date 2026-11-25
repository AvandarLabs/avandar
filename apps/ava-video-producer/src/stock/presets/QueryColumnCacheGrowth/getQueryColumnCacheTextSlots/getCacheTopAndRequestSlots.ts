import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  CACHE_COLUMN_WIDTH,
  CACHE_HEADER_HEIGHT,
  CACHE_ROW_HEIGHT,
  CACHE_TABLE_TOP,
  createCacheNeighbor,
  doesCacheSlotHitAnyPort,
  getCacheSlotDiagnostic,
  getFirstRequestPortIndices,
  QUERY_CACHE_ITEM,
  SET_NOTATION_STATES,
  type CacheColumnLayout,
  type CacheThemeMetrics,
} from "../QueryColumnCacheGrowthTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../QueryColumnCacheGrowth.schema";

const CHECK_MITER_RATIO = 1 / Math.sin(Math.acos(0.1788854382) / 2);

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

function _buildSetNotationSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: CacheThemeMetrics,
): SingleLineTextSlot[] {
  if (!input.showSetNotation) {
    return [];
  }
  const role = _getNativeLabelRole(theme);
  const topBottom = Math.max(0.01, 54 - metrics.cardHalf);
  return [
    {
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
      availableBounds: { ...STOCK_TEXT_CANVAS, height: topBottom },
      ...getCacheSlotDiagnostic({
        theme,
        boxNeighbor: createCacheNeighbor("requests.0.card", "sketch.box"),
      }),
    },
  ];
}

function _buildContextCopySlot(
  input: Readonly<Input>,
  rowCount: number,
  theme: ResolvedVideoTheme,
  metrics: CacheThemeMetrics,
): WrappedTextSlot {
  const tableBottom =
    CACHE_TABLE_TOP +
    CACHE_HEADER_HEIGHT +
    rowCount * CACHE_ROW_HEIGHT +
    Math.max(metrics.tableHalf, metrics.gridHalf);
  return {
    ...getStockLabelSlot(
      theme,
      QUERY_CACHE_ITEM,
      ["copy", "context"],
      input.copy.context,
      60,
      580,
      840,
      14,
      1,
    ),
    availableBounds: {
      x: 0,
      y: tableBottom,
      width: STOCK_TEXT_CANVAS.width,
      height: Math.max(0.01, STOCK_TEXT_CANVAS.height - tableBottom),
    },
    ...getCacheSlotDiagnostic({
      theme,
      boxNeighbor: createCacheNeighbor("table.frame", "sketch.box"),
    }),
  };
}

function _buildPhaseCopySlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: CacheThemeMetrics,
): WrappedTextSlot[] {
  const topBottom = Math.max(0.01, 54 - metrics.cardHalf);
  const diagnostic = getCacheSlotDiagnostic({
    theme,
    boxNeighbor: createCacheNeighbor("requests.cards", "sketch.box"),
  });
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
    return {
      ...base,
      availableBounds: { ...STOCK_TEXT_CANVAS, height: topBottom },
      ...diagnostic,
    };
  });
}

function _getRequestCardBottom(
  lines: ReadonlyArray<{ xMin: number; xMax: number }>,
  missingCount: number,
  portIndices: readonly number[],
  metrics: CacheThemeMetrics,
): number {
  const cardBottom = 54 + 124 - metrics.cardHalf;
  const missingMinX =
    missingCount > 0 ? 139 - metrics.routeHalf : Number.POSITIVE_INFINITY;
  const missingMaxX =
    missingCount > 0
      ? Math.max(700, 139 + (missingCount - 1) * CACHE_COLUMN_WIDTH) +
        metrics.routeHalf
      : Number.NEGATIVE_INFINITY;
  const hitsMissingRoute =
    missingCount > 0 &&
    lines.some((line) => {
      return line.xMax > missingMinX && line.xMin < missingMaxX;
    });
  const afterMissing = hitsMissingRoute
    ? Math.min(cardBottom, 184 - metrics.routeHalf)
    : cardBottom;
  const portExtent = metrics.portRadius + metrics.routeHalf;
  return doesCacheSlotHitAnyPort(lines, portIndices, metrics)
    ? Math.min(afterMissing, 252 - portExtent)
    : afterMissing;
}

function _getRequestCardBounds(
  slot: WrappedTextSlot,
  index: number,
  missingCount: number,
  portIndices: readonly number[],
  metrics: CacheThemeMetrics,
): StockTextRectangle {
  const cardLeft = 60 + index * 440;
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: 400,
    height: 124,
    radius: metrics.cardRadius,
    stroke: metrics.cardHalf,
    top: 54,
  });
  const left = cardLeft + metrics.cardHalf + inset;
  const boxRight = cardLeft + 400 - metrics.cardHalf - inset;
  const lines = getStockSlotLineBounds(slot);
  const checkMinX = 420 - metrics.checkHalf * Math.SQRT1_2;
  const checkMinY = 116 - (metrics.checkHalf * 18) / Math.hypot(18, 26);
  const checkMaxY = 142 + metrics.checkHalf * CHECK_MITER_RATIO;
  const hitsCheck =
    index === 0 &&
    lines.some((line) => {
      return line.yMax > checkMinY && line.yMin < checkMaxY;
    });
  const right = hitsCheck ? Math.min(boxRight, checkMinX) : boxRight;
  const top = 54 + metrics.cardHalf;
  const bottom = _getRequestCardBottom(
    lines,
    missingCount,
    portIndices,
    metrics,
  );
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}

function _buildRequestCardSlots(
  input: Readonly<Input>,
  layout: Readonly<CacheColumnLayout>,
  theme: ResolvedVideoTheme,
  metrics: CacheThemeMetrics,
): WrappedTextSlot[] {
  const portIndices = getFirstRequestPortIndices(input, layout);
  return input.requests.map((request, index) => {
    const base = getStockLabelSlot(
      theme,
      QUERY_CACHE_ITEM,
      ["requests", index, "label"],
      request.label,
      80 + index * 440,
      82,
      330,
      18,
      3,
    );
    return {
      ...base,
      availableBounds: _getRequestCardBounds(
        base,
        index,
        layout.missingIds.length,
        portIndices,
        metrics,
      ),
      ...getCacheSlotDiagnostic({
        theme,
        boxNeighbor: createCacheNeighbor(
          `requests.${index}.card`,
          "sketch.box",
        ),
        shapeNeighbor: createCacheNeighbor(
          index === 0 ? "requests.0.check" : "missing.routes",
          "sketch.shape",
        ),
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
  return [
    _buildContextCopySlot(input, layout.rowCount, theme, metrics),
    ..._buildPhaseCopySlots(input, theme, metrics),
    ..._buildSetNotationSlot(input, theme, metrics),
    ..._buildRequestCardSlots(input, layout, theme, metrics),
  ];
}
