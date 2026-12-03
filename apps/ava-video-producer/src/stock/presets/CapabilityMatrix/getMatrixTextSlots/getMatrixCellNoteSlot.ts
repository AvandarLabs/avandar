import { propEq } from "@avandar/utils";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { MatrixTextGeometry as geometry } from "../MatrixTextGeometry";
import {
  getMatrixCellStateForOption,
  getMatrixLabelSlot,
  getMatrixRoughGeometry,
  getMatrixRowVerticalStrokes,
} from "./getMatrixSlotHelpers";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../CapabilityMatrix.schema";
import type {
  MatrixCellState,
  MatrixMetrics,
  MatrixSlotContext,
} from "./getMatrixTextSlots.types";

type CellHorizontalOptions = {
  base: WrappedTextSlot;
  rowIndex: number;
  optionIndex: number;
  columnX: number;
  columnFocusInset: number;
  nextCellState: MatrixCellState | undefined;
  metrics: MatrixMetrics;
};

type CellLeftOptions = {
  state: MatrixCellState;
  optionIndex: number;
  columnX: number;
  columnFocusInset: number;
  metrics: MatrixMetrics;
};

type CellBoundsOptions = {
  base: WrappedTextSlot;
  currentState: MatrixCellState;
  nextCellState: MatrixCellState | undefined;
  rowIndex: number;
  optionIndex: number;
  metrics: MatrixMetrics;
};

type CellRoughOptions = {
  context: Readonly<MatrixSlotContext>;
  rowId: string;
  optionId: string;
  optionIndex: number;
  fieldPath: ReadonlyArray<string | number>;
  metrics: MatrixMetrics;
};

function _getLastColumnRightLimits(
  base: WrappedTextSlot,
  rowIndex: number,
  metrics: MatrixMetrics,
): number[] {
  const panelHalfStroke = geometry.panel.halfStroke;
  const rowY = geometry.panel.y + rowIndex * geometry.panel.rowHeight;
  const panelInset = getRoundedRectInsetFromTextSlot({
    slot: base,
    width: geometry.panel.width,
    height: metrics.tableHeight,
    radius: metrics.panelCorner,
    stroke: panelHalfStroke,
    top: geometry.panel.y,
  });
  return [
    geometry.panel.right - panelHalfStroke - panelInset,
    ...(metrics.focusKind === "row" && rowIndex === metrics.focusIndex
      ? [
          geometry.panel.right -
            metrics.defaultHalfStroke -
            getRoundedRectInsetFromTextSlot({
              slot: base,
              width: geometry.panel.width,
              height: geometry.panel.rowHeight,
              radius: metrics.focusCorner,
              stroke: metrics.defaultHalfStroke,
              top: rowY,
            }),
        ]
      : []),
  ];
}

function _getCellRightLimit(options: Readonly<CellHorizontalOptions>): number {
  const {
    base,
    rowIndex,
    optionIndex,
    columnX,
    columnFocusInset,
    nextCellState,
    metrics,
  } = options;
  const panelHalfStroke = geometry.panel.halfStroke;
  const isColumnFocused =
    metrics.focusKind === "column" && optionIndex === metrics.focusIndex;
  const sharedColumnStroke =
    metrics.focusKind === "column" &&
    (optionIndex === metrics.focusIndex ||
      optionIndex === metrics.focusIndex - 1)
      ? Math.max(panelHalfStroke, metrics.defaultHalfStroke)
      : panelHalfStroke;
  const rightEdge = columnX + metrics.columnWidth;
  return Math.min(
    rightEdge - sharedColumnStroke,
    ...(nextCellState
      ? [
          rightEdge +
            24 +
            geometry.glyphBounds[nextCellState].left -
            metrics.defaultHalfStroke,
        ]
      : []),
    ...(isColumnFocused
      ? [rightEdge - metrics.defaultHalfStroke - columnFocusInset]
      : []),
    ...(optionIndex === metrics.numOptions - 1
      ? _getLastColumnRightLimits(base, rowIndex, metrics)
      : []),
  );
}

function _getCellLeftLimit(options: Readonly<CellLeftOptions>): number {
  const { state, optionIndex, columnX, columnFocusInset, metrics } = options;
  const panelHalfStroke = geometry.panel.halfStroke;
  const isColumnFocused =
    metrics.focusKind === "column" && optionIndex === metrics.focusIndex;
  const sharedLeft =
    metrics.focusKind === "column" &&
    (optionIndex === metrics.focusIndex ||
      optionIndex === metrics.focusIndex + 1)
      ? Math.max(panelHalfStroke, metrics.defaultHalfStroke)
      : panelHalfStroke;
  return Math.max(
    columnX + sharedLeft,
    columnX +
      24 +
      geometry.glyphBounds[state].right +
      metrics.defaultHalfStroke,
    isColumnFocused
      ? columnX + metrics.defaultHalfStroke + columnFocusInset
      : columnX,
  );
}

function _getCellBounds(options: Readonly<CellBoundsOptions>) {
  const { base, currentState, nextCellState, rowIndex, optionIndex, metrics } =
    options;
  const columnX = geometry.columns.x + metrics.columnWidth * optionIndex;
  const rowY = geometry.panel.y + rowIndex * geometry.panel.rowHeight;
  const isColumnFocused =
    metrics.focusKind === "column" && optionIndex === metrics.focusIndex;
  const columnFocusInset = isColumnFocused
    ? getRoundedRectInsetFromTextSlot({
        slot: base,
        width: metrics.columnWidth,
        height: metrics.tableHeight + 82,
        radius: metrics.focusCorner,
        stroke: metrics.defaultHalfStroke,
        top: geometry.columns.focusTopY,
      })
    : 0;
  const left = _getCellLeftLimit({
    state: currentState,
    optionIndex,
    columnX,
    columnFocusInset,
    metrics,
  });
  const right = _getCellRightLimit({
    base,
    rowIndex,
    optionIndex,
    columnX,
    columnFocusInset,
    nextCellState,
    metrics,
  });
  const vertical = getMatrixRowVerticalStrokes(rowIndex, optionIndex, metrics);
  return {
    x: left,
    y: rowY + vertical.top,
    width: right - left,
    height: geometry.panel.rowHeight - vertical.top - vertical.bottom,
  };
}

function _getCellRoughGeometry(
  options: Readonly<CellRoughOptions>,
): Partial<WrappedTextSlot> {
  const { context, rowId, optionId, optionIndex, fieldPath, metrics } = options;
  const isColumnFocused =
    metrics.focusKind === "column" && optionIndex === metrics.focusIndex;
  return getMatrixRoughGeometry(context, {
    box: {
      item: "capability-matrix",
      slotId: isColumnFocused ? `focus.column.${optionId}` : "table.panel",
      fieldPath: isColumnFocused ? ["focus"] : fieldPath,
      tokenPath: "sketch.box",
    },
    shape: {
      item: "capability-matrix",
      slotId: `cells.${rowId}.${optionId}.glyph`,
      fieldPath,
      tokenPath: "sketch.shape",
    },
  });
}

/**
 * Declares one enabled qualification note slot inside a capability cell for
 * `getMatrixRowSlots`.
 */
export function getMatrixCellNoteSlot(
  context: Readonly<MatrixSlotContext>,
  row: Input["capabilities"][number],
  rowIndex: number,
  optionIndex: number,
  metrics: MatrixMetrics,
): WrappedTextSlot {
  const option = context.input.options[optionIndex];
  const cellIndex = row.cells.findIndex(propEq("optionId", option.id));
  const cell = row.cells[cellIndex];
  const fieldPath = ["capabilities", rowIndex, "cells", cellIndex];
  const base: WrappedTextSlot = {
    ...getMatrixLabelSlot({
      context,
      path: [...fieldPath, "note"],
      text: cell.note,
      shape: geometry.note(rowIndex, optionIndex, metrics.numOptions),
    }),
    slotId: `cells.${row.id}.${option.id}`,
  };
  const nextCellState = getMatrixCellStateForOption(
    row,
    context.input.options[optionIndex + 1],
  );
  return {
    ...base,
    availableBounds: _getCellBounds({
      base,
      currentState: cell.state,
      nextCellState,
      rowIndex,
      optionIndex,
      metrics,
    }),
    ..._getCellRoughGeometry({
      context,
      rowId: row.id,
      optionId: option.id,
      optionIndex,
      fieldPath,
      metrics,
    }),
  };
}
