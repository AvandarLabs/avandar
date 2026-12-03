import { prop } from "@avandar/utils";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  getStockTextPaint,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import { MatrixTextGeometry as geometry } from "../MatrixTextGeometry";
import {
  getMatrixLabelSlot,
  getMatrixRoughGeometry,
} from "./getMatrixSlotHelpers";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../CapabilityMatrix.schema";
import type {
  MatrixMetrics,
  MatrixSlotContext,
} from "./getMatrixTextSlots.types";

function _getCaptionSlot(
  context: Readonly<MatrixSlotContext>,
  metrics: MatrixMetrics,
): WrappedTextSlot {
  const base: WrappedTextSlot = {
    ...getMatrixLabelSlot({
      context,
      path: ["caption"],
      text: context.input.caption,
      shape: geometry.caption,
    }),
    anchor: "middle",
  };
  const paint = getStockTextPaint(base);
  const focusX = geometry.columns.x + metrics.focusIndex * metrics.columnWidth;
  const overlapsColumnFocus =
    metrics.focusKind === "column" &&
    paint !== undefined &&
    paint.xMax >= focusX - metrics.defaultHalfStroke &&
    paint.xMin <= focusX + metrics.columnWidth + metrics.defaultHalfStroke;
  const bottom = overlapsColumnFocus
    ? geometry.columns.focusTopY - metrics.defaultHalfStroke
    : geometry.canvas.height;
  return {
    ...base,
    availableBounds: {
      x: 0,
      y: 0,
      width: geometry.canvas.width,
      height: bottom,
    },
    ...getMatrixRoughGeometry(context, {
      box: overlapsColumnFocus
        ? {
            item: "capability-matrix",
            slotId: `focus.column.${context.input.focus.id}`,
            fieldPath: ["focus"],
            tokenPath: "sketch.box",
          }
        : undefined,
    }),
  };
}

function _getColumnBounds(
  base: WrappedTextSlot,
  optionIndex: number,
  metrics: MatrixMetrics,
) {
  const columnX = geometry.columns.x + metrics.columnWidth * optionIndex;
  const isColumnFocused =
    metrics.focusKind === "column" && optionIndex === metrics.focusIndex;
  const cornerInset = isColumnFocused
    ? getRoundedRectInsetFromTextSlot({
        slot: base,
        width: metrics.columnWidth,
        height: metrics.tableHeight + 82,
        radius: metrics.focusCorner,
        stroke: metrics.defaultHalfStroke,
        top: geometry.columns.focusTopY,
      })
    : 0;
  const leftInset = isColumnFocused
    ? metrics.defaultHalfStroke + cornerInset
    : metrics.focusKind === "column" && optionIndex === metrics.focusIndex + 1
      ? metrics.defaultHalfStroke
      : 0;
  const rightInset = isColumnFocused
    ? metrics.defaultHalfStroke + cornerInset
    : metrics.focusKind === "column" && optionIndex === metrics.focusIndex - 1
      ? metrics.defaultHalfStroke
      : 0;
  const top = isColumnFocused
    ? geometry.columns.focusTopY + metrics.defaultHalfStroke
    : 0;
  const bottomStroke =
    metrics.focusKind === "row" && metrics.focusIndex === 0
      ? Math.max(geometry.panel.halfStroke, metrics.defaultHalfStroke)
      : geometry.panel.halfStroke;
  return {
    x: columnX + leftInset,
    y: top,
    width: metrics.columnWidth - leftInset - rightInset,
    height: geometry.panel.y - bottomStroke - top,
  };
}

function _getColumnSlot(
  context: Readonly<MatrixSlotContext>,
  option: Input["options"][number],
  optionIndex: number,
  metrics: MatrixMetrics,
): WrappedTextSlot {
  const base: WrappedTextSlot = {
    ...getMatrixLabelSlot({
      context,
      path: ["options", optionIndex, "label"],
      text: option.label,
      shape: geometry.column(optionIndex, metrics.numOptions),
    }),
    slotId: `options.${option.id}.label`,
    anchor: "middle",
  };
  const isColumnFocused =
    metrics.focusKind === "column" && optionIndex === metrics.focusIndex;
  return {
    ...base,
    availableBounds: _getColumnBounds(base, optionIndex, metrics),
    ...getMatrixRoughGeometry(context, {
      box: {
        item: "capability-matrix",
        slotId: isColumnFocused ? `focus.column.${option.id}` : "table.panel",
        fieldPath: isColumnFocused ? ["focus"] : ["options", optionIndex],
        tokenPath: "sketch.box",
      },
      shape: {
        item: "capability-matrix",
        slotId: "table.rules",
        fieldPath: ["options", optionIndex],
        tokenPath: "sketch.shape",
      },
    }),
  };
}

/**
 * Declares the centered caption and option column heading slots with mutual
 * clearance for `getMatrixTextSlots`.
 */
export function getMatrixHeadingSlots(
  context: Readonly<MatrixSlotContext>,
  metrics: MatrixMetrics,
): readonly TextSlot[] {
  const caption = _getCaptionSlot(context, metrics);
  const columns = context.input.options.map((option, optionIndex) => {
    return _getColumnSlot(context, option, optionIndex, metrics);
  });
  return withStockTextClearance(
    [caption, ...columns],
    [
      { slotId: "caption", below: columns.map(prop("slotId")) },
      ...columns.map((slot) => {
        return { slotId: slot.slotId, above: ["caption"] };
      }),
    ],
  );
}
