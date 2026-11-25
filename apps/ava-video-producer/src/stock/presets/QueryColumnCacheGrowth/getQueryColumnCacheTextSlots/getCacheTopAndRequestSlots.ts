import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  CACHE_HEADER_HEIGHT,
  CACHE_ROW_HEIGHT,
  CACHE_TABLE_TOP,
  createCacheNeighbor,
  getCacheSlotDiagnostic,
  QUERY_CACHE_ITEM,
  SET_NOTATION_STATES,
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

function _getRequestCardBounds(
  slot: WrappedTextSlot,
  index: number,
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
  const checkMinX = 420 - metrics.checkHalf * Math.SQRT1_2;
  const checkMinY = 116 - (metrics.checkHalf * 18) / Math.hypot(18, 26);
  const checkMaxY = 142 + metrics.checkHalf * CHECK_MITER_RATIO;
  const hitsCheck =
    index === 0 &&
    getStockSlotLineBounds(slot).some((line) => {
      return line.yMax > checkMinY && line.yMin < checkMaxY;
    });
  const right = hitsCheck ? Math.min(boxRight, checkMinX) : boxRight;
  return {
    x: left,
    y: 54 + metrics.cardHalf,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, 124 - 2 * metrics.cardHalf),
  };
}

function _buildRequestCardSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: CacheThemeMetrics,
): WrappedTextSlot[] {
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
      availableBounds: _getRequestCardBounds(base, index, metrics),
      ...getCacheSlotDiagnostic({
        theme,
        boxNeighbor: createCacheNeighbor(
          `requests.${index}.card`,
          "sketch.box",
        ),
        shapeNeighbor:
          index === 0
            ? createCacheNeighbor("requests.0.check", "sketch.shape")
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
  rowCount: number,
  theme: ResolvedVideoTheme,
  metrics: CacheThemeMetrics,
): TextSlot[] {
  return [
    _buildContextCopySlot(input, rowCount, theme, metrics),
    ..._buildPhaseCopySlots(input, theme, metrics),
    ..._buildSetNotationSlot(input, theme, metrics),
    ..._buildRequestCardSlots(input, theme, metrics),
  ];
}
