import {
  withStockTextClearance,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import {
  getCacheColumnLayout,
  getCacheThemeMetrics,
  splitCacheCellLines,
  type CacheColumnLayout,
} from "../QueryColumnCacheGrowthTextGeometry";
import { getCacheMissingColumnSlots } from "./getCacheMissingColumnSlots";
import { getCacheTableSlots } from "./getCacheTableSlots";
import { getCacheTopAndRequestSlots } from "./getCacheTopAndRequestSlots";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { Input } from "../QueryColumnCacheGrowth.schema";

function _buildCellLineRelations(
  layout: CacheColumnLayout,
): StockTextNeighbors[] {
  return layout.union.flatMap((column, columnIndex) => {
    return column.cells.flatMap((cellValue, rowIndex) => {
      if (splitCacheCellLines(cellValue).length < 2) {
        return [];
      }
      const firstId = `columns.${columnIndex}.cells.${rowIndex}.0`;
      const secondId = `columns.${columnIndex}.cells.${rowIndex}.1`;
      return [
        { slotId: firstId, below: [secondId] },
        { slotId: secondId, above: [firstId] },
      ];
    });
  });
}

function _buildHeaderRelations(showSetNotation: boolean): StockTextNeighbors[] {
  if (!showSetNotation) {
    return [];
  }
  return [
    { slotId: "setNotation", right: ["copy.before", "copy.after"] },
    { slotId: "copy.before", left: ["setNotation"] },
    { slotId: "copy.after", left: ["setNotation"] },
  ];
}

/**
 * Declares every painted text slot for `query-column-cache-growth` using pure
 * authored geometry and full-timeline growth bounds.
 *
 * Called by `queryColumnCacheGrowthContract` for Node preflight and by
 * `QueryColumnCacheGrowth` for checked SVG drawing.
 */
export function getQueryColumnCacheTextSlots({
  input,
  theme,
}: StockTextSlotContext<Input>): TextSlot[] {
  const layout = getCacheColumnLayout(input);
  const metrics = getCacheThemeMetrics(theme);
  const rawSlots: TextSlot[] = [
    ...getCacheTopAndRequestSlots(input, layout.rowCount, theme, metrics),
    ...getCacheMissingColumnSlots(input, layout.missingIds, theme, metrics),
    ...getCacheTableSlots(input, layout, theme, metrics),
  ];
  const relations: StockTextNeighbors[] = [
    ..._buildHeaderRelations(input.showSetNotation),
    ..._buildCellLineRelations(layout),
  ];
  return [...withStockTextClearance(rawSlots, relations)];
}
