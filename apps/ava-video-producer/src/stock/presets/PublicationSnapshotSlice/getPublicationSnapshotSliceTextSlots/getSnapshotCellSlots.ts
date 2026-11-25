import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  SNAPSHOT_ITEM,
  createSnapshotNeighbor,
  getSnapshotSlotDiagnostic,
  type SnapshotFramePose,
  type SnapshotThemeMetrics,
} from "../PublicationSnapshotSliceTextGeometry";
import {
  createSnapshotLiveEditSlot,
  getPublishedFrameInnerRect,
  type SnapshotCellInnerOptions,
} from "./getSnapshotMetadataSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../PublicationSnapshotSlice.schema";

/** Shared theme, timeline, and geometry metrics for snapshot slots. */
export type SnapshotBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly SnapshotFramePose[];
  metrics: Readonly<SnapshotThemeMetrics>;
};

function _getCellInnerRect(
  options: Readonly<SnapshotCellInnerOptions>,
): StockTextRectangle {
  const { x, y, width, halfStroke } = options;
  return {
    x: x + halfStroke,
    y: y + halfStroke,
    width: Math.max(0.01, width - halfStroke * 2),
    height: Math.max(0.01, 72 - halfStroke * 2),
  };
}

function _buildSourceCellSlot(
  context: Readonly<SnapshotBuildContext>,
  rowIndex: number,
  columnIndex: number,
  options: Readonly<SnapshotCellInnerOptions>,
): WrappedTextSlot {
  const { input, theme } = context;
  const slotId = `source.cells.${rowIndex}.${columnIndex}`;
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      SNAPSHOT_ITEM,
      ["table", "rows", rowIndex, "cells", columnIndex],
      input.table.rows[rowIndex].cells[columnIndex],
      options.x + 8,
      options.y + 23,
      options.width - 16,
      12,
      4,
    ),
    slotId,
  };
  return {
    ...baseSlot,
    availableBounds: _getCellInnerRect(options),
    ...getSnapshotSlotDiagnostic({
      theme,
      boxNeighbor: createSnapshotNeighbor(`${slotId}.frame`, "sketch.box"),
      motionNeighbor: createSnapshotNeighbor(
        "source.reveal",
        "motion.reveal.easing",
      ),
      motionKinds: ["reveal"],
    }),
  };
}

function _buildSourceCellSlotsForEntry(
  context: Readonly<SnapshotBuildContext>,
  rowIndex: number,
  columnIndex: number,
): WrappedTextSlot[] {
  const { input, metrics } = context;
  const row = input.table.rows[rowIndex];
  const column = input.table.columns[columnIndex];
  const selected =
    input.selection.rowIds.includes(row.id) &&
    input.selection.columnIds.includes(column.id);
  if (!selected && !input.showExcludedCells) {
    return [];
  }
  const width = 400 / input.table.columns.length;
  const options: SnapshotCellInnerOptions = {
    x: 52 + columnIndex * width,
    y: 240 + rowIndex * 72,
    width,
    halfStroke: selected
      ? Math.max(metrics.hairlineHalf, metrics.defaultHalf)
      : metrics.hairlineHalf,
  };
  const cellSlot = _buildSourceCellSlot(
    context,
    rowIndex,
    columnIndex,
    options,
  );
  const isEditTarget =
    row.id === input.liveEdit.rowId && column.id === input.liveEdit.columnId;
  return isEditTarget
    ? [cellSlot, createSnapshotLiveEditSlot(context, options)]
    : [cellSlot];
}

function _getSnapshotCellBoundsAcrossPoses(
  context: Readonly<SnapshotBuildContext>,
  baseSlot: WrappedTextSlot,
  selectedRow: number,
  options: Readonly<SnapshotCellInnerOptions>,
): StockTextRectangle {
  const { timeline, metrics } = context;
  const cellInner = _getCellInnerRect(options);
  return timeline
    .filter((pose) => {
      return pose.selectedRowVisible[selectedRow];
    })
    .reduce<StockTextRectangle>((current, pose) => {
      const deltaY = pose.selectedRowY[selectedRow] - options.y;
      const withCanvas = getIntersectedStockBounds(current, {
        x: 0,
        y: -deltaY,
        width: STOCK_TEXT_CANVAS.width,
        height: STOCK_TEXT_CANVAS.height,
      });
      return getIntersectedStockBounds(
        withCanvas,
        getPublishedFrameInnerRect(baseSlot, metrics.cellCornerRadius, deltaY),
      );
    }, cellInner);
}

function _createSnapshotCellSlot(
  context: Readonly<SnapshotBuildContext>,
  baseSlot: WrappedTextSlot,
  selectedRow: number,
  options: Readonly<SnapshotCellInnerOptions>,
): WrappedTextSlot {
  return {
    ...baseSlot,
    availableBounds: _getSnapshotCellBoundsAcrossPoses(
      context,
      baseSlot,
      selectedRow,
      options,
    ),
    ...getSnapshotSlotDiagnostic({
      theme: context.theme,
      boxNeighbor: createSnapshotNeighbor(
        `${baseSlot.slotId}.frame`,
        "sketch.box",
      ),
      motionNeighbor: createSnapshotNeighbor(
        "snapshot.descent",
        "motion.travel.easing",
      ),
      motionKinds: ["travel", "reveal"],
    }),
  };
}

function _buildSnapshotCellSlot(
  context: Readonly<SnapshotBuildContext>,
  rowIndex: number,
  columnIndex: number,
): WrappedTextSlot[] {
  const { input, theme, metrics } = context;
  const selectedRow = input.selection.rowIds.indexOf(
    input.table.rows[rowIndex].id,
  );
  const selectedCol = input.selection.columnIds.indexOf(
    input.table.columns[columnIndex].id,
  );
  if (selectedRow < 0 || selectedCol < 0) {
    return [];
  }
  const width = 400 / input.selection.columnIds.length;
  const options: SnapshotCellInnerOptions = {
    x: 508 + selectedCol * width,
    y: 240 + selectedRow * 72,
    width,
    halfStroke: Math.max(metrics.hairlineHalf, metrics.defaultHalf),
  };
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      SNAPSHOT_ITEM,
      ["table", "rows", rowIndex, "cells", columnIndex],
      input.table.rows[rowIndex].cells[columnIndex],
      options.x + 8,
      options.y + 23,
      width - 16,
      12,
      4,
    ),
    slotId: `snapshot.cells.${selectedRow}.${selectedCol}`,
  };
  return [_createSnapshotCellSlot(context, baseSlot, selectedRow, options)];
}

/**
 * Declares source live cells, the post-edit target value, and snapshot copy
 * cells in authored render order for `publication-snapshot-slice`.
 */
export function getSnapshotCellSlots(
  context: Readonly<SnapshotBuildContext>,
): WrappedTextSlot[] {
  const { rows, columns } = context.input.table;
  const pairs = rows.flatMap((_row, rowIndex) => {
    return columns.map((_col, columnIndex) => {
      return { rowIndex, columnIndex };
    });
  });
  return [
    ...pairs.flatMap(({ rowIndex, columnIndex }) => {
      return _buildSourceCellSlotsForEntry(context, rowIndex, columnIndex);
    }),
    ...pairs.flatMap(({ rowIndex, columnIndex }) => {
      return _buildSnapshotCellSlot(context, rowIndex, columnIndex);
    }),
  ];
}
