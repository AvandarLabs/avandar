import { propEq } from "@avandar/utils";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import {
  CACHE_COLUMN_WIDTH,
  CACHE_HEADER_HEIGHT,
  CACHE_ROW_HEIGHT,
  CACHE_TABLE_TOP,
  createCacheNeighbor,
  getCachePortIntrusionBottom,
  getCacheSlotDiagnostic,
  getCacheSlotHorizontalSpans,
  getFirstRequestPortIndices,
  QUERY_CACHE_ITEM,
  splitCacheCellLines,
  type CacheColumnLayout,
  type CacheSlotDiagnostic,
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

type TableColumnContext = Readonly<{
  layout: CacheColumnLayout;
  index: number;
  columnId: string;
  isAdded: boolean;
  isFirstRequestTarget: boolean;
  portIndices: readonly number[];
}>;

function _getOuterCornerInset(
  slot: TextSlot,
  columnCount: number,
  rowCount: number,
  metrics: CacheThemeMetrics,
): number {
  return getRoundedRectInsetFromTextSlot({
    slot,
    width: columnCount * CACHE_COLUMN_WIDTH,
    height: CACHE_HEADER_HEIGHT + rowCount * CACHE_ROW_HEIGHT,
    radius: metrics.tableRadius,
    stroke: metrics.tableHalf,
    top: CACHE_TABLE_TOP,
  });
}

function _getCornerInsetForEdges(
  slot: TextSlot,
  useOriginal: boolean,
  useUnion: boolean,
  layout: CacheColumnLayout,
  metrics: CacheThemeMetrics,
): number {
  const originalInset = useOriginal
    ? _getOuterCornerInset(
        slot,
        layout.original.length,
        layout.rowCount,
        metrics,
      )
    : 0;
  const unionInset = useUnion
    ? _getOuterCornerInset(slot, layout.union.length, layout.rowCount, metrics)
    : 0;
  return Math.max(originalInset, unionInset);
}

function _getColumnHorizontalEdges(
  slot: TextSlot,
  context: TableColumnContext,
  metrics: CacheThemeMetrics,
): { left: number; right: number } {
  const { index, layout } = context;
  const colLeft = 60 + index * CACHE_COLUMN_WIDTH;
  const isOuterLeft = index === 0;
  const isPreRight = index === layout.original.length - 1;
  const isUnionRight = index === layout.union.length - 1;
  const leftInset = _getCornerInsetForEdges(
    slot,
    isOuterLeft,
    isOuterLeft,
    layout,
    metrics,
  );
  const rightInset = _getCornerInsetForEdges(
    slot,
    isPreRight,
    isUnionRight,
    layout,
    metrics,
  );
  const outerStroke = Math.max(metrics.tableHalf, metrics.gridHalf);
  const leftStroke = isOuterLeft ? outerStroke : metrics.gridHalf;
  const rightStroke =
    isPreRight || isUnionRight ? outerStroke : metrics.gridHalf;
  return {
    left: colLeft + leftStroke + leftInset,
    right: colLeft + CACHE_COLUMN_WIDTH - rightStroke - rightInset,
  };
}

function _getColumnHeaderTop(
  base: WrappedTextSlot,
  context: TableColumnContext,
  metrics: CacheThemeMetrics,
): number {
  const spans = getCacheSlotHorizontalSpans(base);
  const hitsMissingCard = context.layout.missingIds.some(
    (_id, missingIndex) => {
      const cardLeft = 60 + missingIndex * CACHE_COLUMN_WIDTH;
      return spans.some((span) => {
        return (
          span.xMax > cardLeft - metrics.missingHalf &&
          span.xMin < cardLeft + 158 + metrics.missingHalf
        );
      });
    },
  );
  return Math.max(
    CACHE_TABLE_TOP + metrics.tableHalf,
    hitsMissingCard ? 251 + metrics.missingHalf : 0,
    getCachePortIntrusionBottom(base, context.portIndices, metrics),
  );
}

function _getColumnDiagnostic(
  context: TableColumnContext,
  theme: ResolvedVideoTheme,
  includeFirstRequest: boolean,
): CacheSlotDiagnostic | undefined {
  const hasMotion =
    context.isAdded || (includeFirstRequest && context.isFirstRequestTarget);
  return getCacheSlotDiagnostic({
    theme,
    boxNeighbor: createCacheNeighbor("table.frame", "sketch.box"),
    shapeNeighbor: createCacheNeighbor(
      `columns.${context.index}.divider`,
      "sketch.shape",
    ),
    motionNeighbor: hasMotion
      ? createCacheNeighbor("table.growth", "motion.travel.easing")
      : undefined,
  });
}

function _buildColumnHeaderSlot(
  column: Input["columns"][number],
  schemaIndex: number,
  context: TableColumnContext,
  theme: ResolvedVideoTheme,
  metrics: CacheThemeMetrics,
): WrappedTextSlot {
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      QUERY_CACHE_ITEM,
      ["columns", schemaIndex, "label"],
      column.label,
      70 + context.index * CACHE_COLUMN_WIDTH,
      280,
      148,
      14,
      4,
    ),
    slotId: `columns.${context.index}.label`,
  };
  const { left, right } = _getColumnHorizontalEdges(base, context, metrics);
  const top = _getColumnHeaderTop(base, context, metrics);
  const bottom = CACHE_TABLE_TOP + CACHE_HEADER_HEIGHT - metrics.gridHalf;
  return {
    ...base,
    availableBounds: {
      x: left,
      y: top,
      width: Math.max(0.01, right - left),
      height: Math.max(0.01, bottom - top),
    },
    ..._getColumnDiagnostic(context, theme, true),
  };
}

function _getRowVerticalSpan(
  rowIndex: number,
  rowCount: number,
  metrics: CacheThemeMetrics,
): { top: number; bottom: number } {
  const rowTop =
    CACHE_TABLE_TOP + CACHE_HEADER_HEIGHT + rowIndex * CACHE_ROW_HEIGHT;
  const bottomStroke =
    rowIndex === rowCount - 1
      ? Math.max(metrics.tableHalf, metrics.gridHalf)
      : metrics.gridHalf;
  return {
    top: rowTop + metrics.gridHalf,
    bottom: rowTop + CACHE_ROW_HEIGHT - bottomStroke,
  };
}

function _buildCellLineSlots(
  cellValue: string,
  schemaIndex: number,
  rowIndex: number,
  context: TableColumnContext,
  theme: ResolvedVideoTheme,
  metrics: CacheThemeMetrics,
): SingleLineTextSlot[] {
  const { top, bottom } = _getRowVerticalSpan(
    rowIndex,
    context.layout.rowCount,
    metrics,
  );
  const diagnostic = _getColumnDiagnostic(context, theme, false);
  return splitCacheCellLines(cellValue).map((lineText, lineIndex) => {
    const base = getLiteralDataTextSlot({
      theme,
      item: QUERY_CACHE_ITEM,
      slotId: `columns.${context.index}.cells.${rowIndex}.${lineIndex}`,
      fieldPath: ["columns", schemaIndex, "cells", rowIndex],
      text: lineText,
      x: 70 + context.index * CACHE_COLUMN_WIDTH,
      y: 351 + rowIndex * CACHE_ROW_HEIGHT + lineIndex * 17,
      width: Math.max(0.01, CACHE_COLUMN_WIDTH - 10 - metrics.gridHalf),
    });
    const { left, right } = _getColumnHorizontalEdges(base, context, metrics);
    const cellTop = Math.max(
      top,
      getCachePortIntrusionBottom(base, context.portIndices, metrics),
    );
    return {
      ...base,
      availableBounds: {
        x: left,
        y: cellTop,
        width: Math.max(0.01, right - left),
        height: Math.max(0.01, bottom - cellTop),
      },
      ...diagnostic,
    };
  });
}

/**
 * Declares cached relation column headers and literal cell line slots for
 * `getQueryColumnCacheTextSlots`.
 */
export function getCacheTableSlots(
  input: Readonly<Input>,
  layout: CacheColumnLayout,
  theme: ResolvedVideoTheme,
  metrics: CacheThemeMetrics,
): TextSlot[] {
  const cachedSet = new Set(input.cachedColumnIds);
  const firstRequestSet = new Set(input.requests[0].columnIds);
  const portIndices = getFirstRequestPortIndices(input, layout);
  return layout.union.flatMap((column, index) => {
    const schemaIndex = input.columns.findIndex(propEq("id", column.id));
    const context: TableColumnContext = {
      layout,
      index,
      columnId: column.id,
      isAdded: !cachedSet.has(column.id),
      isFirstRequestTarget: firstRequestSet.has(column.id),
      portIndices,
    };
    const header = _buildColumnHeaderSlot(
      column,
      schemaIndex,
      context,
      theme,
      metrics,
    );
    const cells = column.cells.flatMap((cellValue, rowIndex) => {
      return _buildCellLineSlots(
        cellValue,
        schemaIndex,
        rowIndex,
        context,
        theme,
        metrics,
      );
    });
    return [header, ...cells];
  });
}
