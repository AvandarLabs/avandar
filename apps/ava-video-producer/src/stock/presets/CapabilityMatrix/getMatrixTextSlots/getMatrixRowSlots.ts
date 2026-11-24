import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { MatrixTextGeometry as geometry } from "../MatrixTextGeometry";
import { getMatrixCellNoteSlot } from "./getMatrixCellNoteSlot";
import {
  getMatrixLabelSlot,
  getMatrixRoughGeometry,
  getMatrixRowVerticalStrokes,
  getRequiredMatrixCellState,
} from "./getMatrixSlotHelpers";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../CapabilityMatrix.schema";
import type {
  MatrixCellState,
  MatrixMetrics,
  MatrixSlotContext,
} from "./getMatrixTextSlots.types";

function _getRowLabelRightLimit(
  firstCellState: MatrixCellState,
  metrics: MatrixMetrics,
): number {
  const panelHalfStroke = geometry.panel.halfStroke;
  const dividerRight =
    geometry.columns.x -
    (metrics.focusKind === "column" && metrics.focusIndex === 0
      ? Math.max(panelHalfStroke, metrics.defaultHalfStroke)
      : panelHalfStroke);
  const firstGlyphLeft =
    geometry.columns.x +
    24 +
    geometry.glyphBounds[firstCellState].left -
    metrics.defaultHalfStroke;
  return Math.min(dividerRight, firstGlyphLeft);
}

function _getRowLabelBounds(
  base: WrappedTextSlot,
  rowIndex: number,
  firstCellState: MatrixCellState,
  metrics: MatrixMetrics,
) {
  const rowY = geometry.panel.y + rowIndex * geometry.panel.rowHeight;
  const panelHalfStroke = geometry.panel.halfStroke;
  const vertical = getMatrixRowVerticalStrokes(rowIndex, undefined, metrics);
  const panelLeft =
    geometry.panel.x +
    panelHalfStroke +
    getRoundedRectInsetFromTextSlot({
      slot: base,
      width: geometry.panel.width,
      height: metrics.tableHeight,
      radius: metrics.panelCorner,
      stroke: panelHalfStroke,
      top: geometry.panel.y,
    });
  const focusLeft =
    metrics.focusKind === "row" && rowIndex === metrics.focusIndex
      ? geometry.panel.x +
        metrics.defaultHalfStroke +
        getRoundedRectInsetFromTextSlot({
          slot: base,
          width: geometry.panel.width,
          height: geometry.panel.rowHeight,
          radius: metrics.focusCorner,
          stroke: metrics.defaultHalfStroke,
          top: rowY,
        })
      : panelLeft;
  const left = Math.max(panelLeft, focusLeft);
  const right = _getRowLabelRightLimit(firstCellState, metrics);
  return {
    x: left,
    y: rowY + vertical.top,
    width: right - left,
    height: geometry.panel.rowHeight - vertical.top - vertical.bottom,
  };
}

function _getRowLabelSlot(
  context: Readonly<MatrixSlotContext>,
  row: Input["capabilities"][number],
  rowIndex: number,
  metrics: MatrixMetrics,
): WrappedTextSlot {
  const base: WrappedTextSlot = {
    ...getMatrixLabelSlot({
      context,
      path: ["capabilities", rowIndex, "label"],
      text: row.label,
      shape: geometry.row(rowIndex),
    }),
    slotId: `capabilities.${row.id}.label`,
  };
  const firstCellState = getRequiredMatrixCellState(
    row,
    context.input.options[0],
  );
  const isRowFocused =
    metrics.focusKind === "row" && rowIndex === metrics.focusIndex;
  return {
    ...base,
    availableBounds: _getRowLabelBounds(
      base,
      rowIndex,
      firstCellState,
      metrics,
    ),
    ...getMatrixRoughGeometry(context, {
      box: {
        item: "capability-matrix",
        slotId: isRowFocused ? `focus.row.${row.id}` : "table.panel",
        fieldPath: isRowFocused ? ["focus"] : ["capabilities", rowIndex],
        tokenPath: "sketch.box",
      },
      shape: {
        item: "capability-matrix",
        slotId: "table.rules",
        fieldPath: ["capabilities", rowIndex],
        tokenPath: "sketch.shape",
      },
    }),
  };
}

/**
 * Declares every row label and conditional cell note slot for
 * `getMatrixTextSlots`.
 */
export function getMatrixRowSlots(
  context: Readonly<MatrixSlotContext>,
  metrics: MatrixMetrics,
): WrappedTextSlot[] {
  return context.input.capabilities.flatMap((row, rowIndex) => {
    return [
      _getRowLabelSlot(context, row, rowIndex, metrics),
      ...(context.input.showNotes
        ? context.input.options.map((_, optionIndex) => {
            return getMatrixCellNoteSlot(
              context,
              row,
              rowIndex,
              optionIndex,
              metrics,
            );
          })
        : []),
    ];
  });
}
