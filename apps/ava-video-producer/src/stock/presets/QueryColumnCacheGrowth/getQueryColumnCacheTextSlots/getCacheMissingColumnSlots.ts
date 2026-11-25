import { propEq } from "@avandar/utils";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import {
  CACHE_COLUMN_WIDTH,
  CACHE_TABLE_TOP,
  createCacheNeighbor,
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

function _getMissingCardBounds(
  slot: WrappedTextSlot,
  index: number,
  metrics: CacheThemeMetrics,
): StockTextRectangle {
  const cardLeft = 60 + index * CACHE_COLUMN_WIDTH;
  const left = cardLeft + metrics.missingHalf;
  const boxRight = cardLeft + 158 - metrics.missingHalf;
  const plusMinX = Math.min(
    198 + index * CACHE_COLUMN_WIDTH,
    203 + index * CACHE_COLUMN_WIDTH - metrics.missingHalf,
  );
  const plusMinY = Math.min(233, 238 - metrics.missingHalf);
  const plusMaxY = Math.max(243, 238 + metrics.missingHalf);
  const hitsPlus = getStockSlotLineBounds(slot).some((line) => {
    return line.yMax > plusMinY && line.yMin < plusMaxY;
  });
  const right = hitsPlus ? Math.min(boxRight, plusMinX) : boxRight;
  const top = Math.max(
    191 + metrics.missingHalf,
    178 + metrics.cardHalf,
    184 + metrics.routeHalf,
  );
  const bottom = Math.min(
    251 - metrics.missingHalf,
    CACHE_TABLE_TOP - metrics.tableHalf,
  );
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}

/**
 * Declares missing-column callout slots for `getQueryColumnCacheTextSlots`.
 */
export function getCacheMissingColumnSlots(
  input: Readonly<Input>,
  missingIds: readonly string[],
  theme: ResolvedVideoTheme,
  metrics: CacheThemeMetrics,
): WrappedTextSlot[] {
  return missingIds.flatMap((id, index) => {
    const columnIndex = input.columns.findIndex(propEq("id", id));
    if (columnIndex < 0) {
      return [];
    }
    const base: WrappedTextSlot = {
      ...getStockLabelSlot(
        theme,
        QUERY_CACHE_ITEM,
        ["columns", columnIndex, "label"],
        input.columns[columnIndex].label,
        70 + index * CACHE_COLUMN_WIDTH,
        210,
        138,
        14,
        3,
      ),
      slotId: `missingColumns.${index}.label`,
    };
    return [
      {
        ...base,
        availableBounds: _getMissingCardBounds(base, index, metrics),
        ...getCacheSlotDiagnostic({
          theme,
          boxNeighbor: createCacheNeighbor(
            `missingColumns.${index}.card`,
            "sketch.box",
          ),
          shapeNeighbor: createCacheNeighbor(
            `missingColumns.${index}.plus`,
            "sketch.shape",
          ),
        }),
      },
    ];
  });
}
