import { getStockTextPaint } from "../../../primitives/stockTextSlots";
import { MatrixTextGeometry as geometry } from "../MatrixTextGeometry";
import {
  getMatrixLabelSlot,
  getMatrixRoughGeometry,
} from "./getMatrixSlotHelpers";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type {
  MatrixCellState,
  MatrixMetrics,
  MatrixSlotContext,
} from "./getMatrixTextSlots.types";

function _getLegendTop(
  base: WrappedTextSlot,
  left: number,
  right: number,
  metrics: MatrixMetrics,
): number {
  const tableBottom = geometry.panel.y + metrics.tableHeight;
  const baseTop = tableBottom + geometry.panel.halfStroke;
  const lastRowFocused =
    metrics.focusKind === "row" && metrics.focusIndex === metrics.numRows - 1;
  const focusX = geometry.columns.x + metrics.focusIndex * metrics.columnWidth;
  const paint = getStockTextPaint(base);
  const spanMin = paint ? paint.xMin : left;
  const spanMax = paint ? paint.xMax : right;
  const underColumnFocus =
    metrics.focusKind === "column" &&
    spanMax >= focusX - metrics.defaultHalfStroke &&
    spanMin <= focusX + metrics.columnWidth + metrics.defaultHalfStroke;
  return lastRowFocused || underColumnFocus
    ? Math.max(baseTop, tableBottom + metrics.defaultHalfStroke)
    : baseTop;
}

function _getLegendHorizontalBounds(
  state: MatrixCellState,
  stateIndex: number,
  defaultHalfStroke: number,
): Readonly<{ left: number; right: number }> {
  const { glyphStartX, strideX, states } = geometry.legendLayout;
  const left =
    glyphStartX +
    stateIndex * strideX +
    geometry.glyphBounds[state].right +
    defaultHalfStroke;
  const right =
    stateIndex + 1 < states.length
      ? glyphStartX +
        (stateIndex + 1) * strideX +
        geometry.glyphBounds[states[stateIndex + 1]].left -
        defaultHalfStroke
      : geometry.canvas.width;
  return { left, right };
}

function _getLegendSlot(
  context: Readonly<MatrixSlotContext>,
  state: MatrixCellState,
  stateIndex: number,
  metrics: MatrixMetrics,
): WrappedTextSlot {
  const fieldPath = ["stateLabels", state];
  const base = getMatrixLabelSlot({
    context,
    path: fieldPath,
    text: context.input.stateLabels[state],
    shape: geometry.legend(stateIndex),
  });
  const { left, right } = _getLegendHorizontalBounds(
    state,
    stateIndex,
    metrics.defaultHalfStroke,
  );
  const top = _getLegendTop(base, left, right, metrics);
  return {
    ...base,
    availableBounds: {
      x: left,
      y: top,
      width: right - left,
      height: geometry.canvas.height - top,
    },
    ...getMatrixRoughGeometry(context, {
      shape: {
        item: "capability-matrix",
        slotId: `stateLabels.${state}.glyph`,
        fieldPath,
        tokenPath: "sketch.shape",
      },
      box: {
        item: "capability-matrix",
        slotId: "table.panel",
        fieldPath,
        tokenPath: "sketch.box",
      },
    }),
  };
}

/** Declares all four categorical legend slots for `getMatrixTextSlots`. */
export function getMatrixLegendSlots(
  context: Readonly<MatrixSlotContext>,
  metrics: MatrixMetrics,
): WrappedTextSlot[] {
  return geometry.legendLayout.states.map((state, stateIndex) => {
    return _getLegendSlot(context, state, stateIndex, metrics);
  });
}
