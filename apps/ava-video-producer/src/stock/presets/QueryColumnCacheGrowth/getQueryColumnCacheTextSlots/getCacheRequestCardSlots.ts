import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import {
  CACHE_COLUMN_WIDTH,
  createCacheNeighbor,
  doesCacheSlotHitAnyPort,
  getCacheSlotDiagnostic,
  QUERY_CACHE_ITEM,
  type CacheThemeMetrics,
} from "../QueryColumnCacheGrowthTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../QueryColumnCacheGrowth.schema";

const CHECK_MITER_RATIO = 1 / Math.sin(Math.acos(0.1788854382) / 2);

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

/**
 * Declares request-card label slots with checkmark, route, and port-circle
 * clearance for `getCacheTopAndRequestSlots`.
 */
export function getCacheRequestCardSlots(
  input: Readonly<Input>,
  missingCount: number,
  portIndices: readonly number[],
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
      availableBounds: _getRequestCardBounds(
        base,
        index,
        missingCount,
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
