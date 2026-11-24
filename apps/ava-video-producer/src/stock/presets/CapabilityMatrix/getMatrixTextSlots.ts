import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import {
  getStockLabelSlot,
  getStockTextPaint,
  withStockTextClearance,
} from "../../primitives/stockTextSlots";
import { MatrixTextGeometry as geometry } from "./MatrixTextGeometry";
import type {
  TextSlot,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { Input } from "./CapabilityMatrix.schema";

type Context = StockTextSlotContext<Input>;
type SlotShape =
  | typeof geometry.caption
  | ReturnType<typeof geometry.column>
  | ReturnType<typeof geometry.row>
  | ReturnType<typeof geometry.note>
  | ReturnType<typeof geometry.legend>;
type MatrixMetrics = Readonly<{
  numOptions: number;
  numRows: number;
  columnWidth: number;
  tableHeight: number;
  defaultHalfStroke: number;
  panelCorner: number;
  focusCorner: number;
  focusKind: Input["focus"]["kind"];
  focusIndex: number;
}>;
type CellState = Input["capabilities"][number]["cells"][number]["state"];

function _getSlot(
  context: Readonly<Context>,
  path: ReadonlyArray<string | number>,
  text: string,
  shape: Readonly<SlotShape>,
): WrappedTextSlot {
  return getStockLabelSlot(
    context.theme,
    "capability-matrix",
    path,
    text,
    shape.x,
    shape.y,
    shape.width,
    shape.fontSize,
    shape.maxLines,
  );
}

function _getRoundedInset(
  slot: WrappedTextSlot,
  width: number,
  height: number,
  radius: number,
  stroke: number,
  top: number,
): number {
  const paint = getStockTextPaint(slot);
  const radiusX = Math.min(radius, width / 2);
  const radiusY = Math.min(radius, height / 2);
  const minimum = paint ? paint.yMin - top - stroke : 0;
  const maximum = paint ? paint.yMax - top + stroke : height;
  const distance = paint
    ? Math.min(
        radiusY,
        Math.max(0, radiusY - minimum, radiusY - (height - maximum)),
      )
    : 0;
  return radiusY > 0
    ? Math.ceil(radiusX * (1 - Math.sqrt(1 - (distance / radiusY) ** 2)) * 64) /
        64
    : 0;
}

function _getRoughGeometry(
  context: Readonly<Context>,
  options: Readonly<{ box?: TextSlotIdentity; shape?: TextSlotIdentity }>,
): Partial<WrappedTextSlot> {
  if (options.box && context.theme.semantic.sketch.box.roughness) {
    return {
      unsupportedGeometry: "rough-box",
      unsupportedGeometryField: "sketch.box",
      unsupportedNeighbors: [options.box],
    };
  }
  if (options.shape && context.theme.semantic.sketch.shape.roughness) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedGeometryField: "sketch.shape",
      unsupportedNeighbors: [options.shape],
    };
  }
  return {};
}

function _getMetrics(context: Readonly<Context>): MatrixMetrics {
  const { input, theme } = context;
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const numOptions = input.options.length;
  const numRows = input.capabilities.length;
  const focusIndex =
    input.focus.kind === "row"
      ? input.capabilities.findIndex((row) => {
          return row.id === input.focus.id;
        })
      : input.focus.kind === "column"
        ? input.options.findIndex((option) => {
            return option.id === input.focus.id;
          })
        : -1;
  return {
    numOptions,
    numRows,
    columnWidth: geometry.columns.width / numOptions,
    tableHeight: numRows * geometry.panel.rowHeight,
    defaultHalfStroke: scales.stroke(theme.semantic.stroke.default) / 2,
    panelCorner: scales.corner(geometry.panel.corner),
    focusCorner: scales.corner(geometry.columns.focusCorner),
    focusKind: input.focus.kind,
    focusIndex,
  };
}

function _getCaptionSlot(
  context: Readonly<Context>,
  metrics: MatrixMetrics,
): WrappedTextSlot {
  const base: WrappedTextSlot = {
    ..._getSlot(context, ["caption"], context.input.caption, geometry.caption),
    anchor: "middle",
  };
  const paint = getStockTextPaint(base);
  const focusX = geometry.columns.x + metrics.focusIndex * metrics.columnWidth;
  const overlapsColumnFocus =
    metrics.focusKind === "column" &&
    paint !== null &&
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
    ..._getRoughGeometry(context, {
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
  index: number,
  metrics: MatrixMetrics,
) {
  const colX = geometry.columns.x + metrics.columnWidth * index;
  const isFocused =
    metrics.focusKind === "column" && index === metrics.focusIndex;
  const cornerInset = isFocused
    ? _getRoundedInset(
        base,
        metrics.columnWidth,
        metrics.tableHeight + 82,
        metrics.focusCorner,
        metrics.defaultHalfStroke,
        geometry.columns.focusTopY,
      )
    : 0;
  const leftInset = isFocused
    ? metrics.defaultHalfStroke + cornerInset
    : metrics.focusKind === "column" && index === metrics.focusIndex + 1
      ? metrics.defaultHalfStroke
      : 0;
  const rightInset = isFocused
    ? metrics.defaultHalfStroke + cornerInset
    : metrics.focusKind === "column" && index === metrics.focusIndex - 1
      ? metrics.defaultHalfStroke
      : 0;
  const top = isFocused
    ? geometry.columns.focusTopY + metrics.defaultHalfStroke
    : 0;
  const bottomStroke =
    metrics.focusKind === "row" && metrics.focusIndex === 0
      ? Math.max(geometry.panel.halfStroke, metrics.defaultHalfStroke)
      : geometry.panel.halfStroke;
  return {
    x: colX + leftInset,
    y: top,
    width: metrics.columnWidth - leftInset - rightInset,
    height: geometry.panel.y - bottomStroke - top,
  };
}

function _getColumnSlot(
  context: Readonly<Context>,
  option: Input["options"][number],
  index: number,
  metrics: MatrixMetrics,
): WrappedTextSlot {
  const base: WrappedTextSlot = {
    ..._getSlot(
      context,
      ["options", index, "label"],
      option.label,
      geometry.column(index, metrics.numOptions),
    ),
    slotId: `options.${option.id}.label`,
    anchor: "middle",
  };
  const isFocused =
    metrics.focusKind === "column" && index === metrics.focusIndex;
  return {
    ...base,
    availableBounds: _getColumnBounds(base, index, metrics),
    ..._getRoughGeometry(context, {
      box: {
        item: "capability-matrix",
        slotId: isFocused ? `focus.column.${option.id}` : "table.panel",
        fieldPath: isFocused ? ["focus"] : ["options", index],
        tokenPath: "sketch.box",
      },
      shape: {
        item: "capability-matrix",
        slotId: "table.rules",
        fieldPath: ["options", index],
        tokenPath: "sketch.shape",
      },
    }),
  };
}

function _getRowVerticalStrokes(
  rowIndex: number,
  optionIndex: number | undefined,
  metrics: MatrixMetrics,
): Readonly<{ top: number; bottom: number }> {
  const half = geometry.panel.halfStroke;
  const top =
    metrics.focusKind === "row" &&
    (rowIndex === metrics.focusIndex || rowIndex === metrics.focusIndex + 1)
      ? Math.max(half, metrics.defaultHalfStroke)
      : half;
  const rowBottom =
    metrics.focusKind === "row" &&
    (rowIndex === metrics.focusIndex || rowIndex === metrics.focusIndex - 1)
      ? Math.max(half, metrics.defaultHalfStroke)
      : half;
  const colBottom =
    optionIndex !== undefined &&
    metrics.focusKind === "column" &&
    optionIndex === metrics.focusIndex &&
    rowIndex === metrics.numRows - 1
      ? Math.max(half, metrics.defaultHalfStroke)
      : half;
  return { top, bottom: Math.max(rowBottom, colBottom) };
}

function _getRowLabelRightLimit(
  firstCellState: CellState,
  metrics: MatrixMetrics,
): number {
  const dividerRight =
    geometry.columns.x -
    (metrics.focusKind === "column" && metrics.focusIndex === 0
      ? Math.max(geometry.panel.halfStroke, metrics.defaultHalfStroke)
      : geometry.panel.halfStroke);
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
  firstCellState: CellState,
  metrics: MatrixMetrics,
) {
  const rowY = geometry.panel.y + rowIndex * geometry.panel.rowHeight;
  const vertical = _getRowVerticalStrokes(rowIndex, undefined, metrics);
  const panelLeft =
    geometry.panel.x +
    geometry.panel.halfStroke +
    _getRoundedInset(
      base,
      geometry.panel.width,
      metrics.tableHeight,
      metrics.panelCorner,
      geometry.panel.halfStroke,
      geometry.panel.y,
    );
  const focusLeft =
    metrics.focusKind === "row" && rowIndex === metrics.focusIndex
      ? geometry.panel.x +
        metrics.defaultHalfStroke +
        _getRoundedInset(
          base,
          geometry.panel.width,
          geometry.panel.rowHeight,
          metrics.focusCorner,
          metrics.defaultHalfStroke,
          rowY,
        )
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
  context: Readonly<Context>,
  row: Input["capabilities"][number],
  rowIndex: number,
  metrics: MatrixMetrics,
): WrappedTextSlot {
  const base: WrappedTextSlot = {
    ..._getSlot(
      context,
      ["capabilities", rowIndex, "label"],
      row.label,
      geometry.row(rowIndex),
    ),
    slotId: `capabilities.${row.id}.label`,
  };
  const firstOptionId = context.input.options[0].id;
  const firstCell = row.cells.find((candidate) => {
    return candidate.optionId === firstOptionId;
  })!;
  const isFocused =
    metrics.focusKind === "row" && rowIndex === metrics.focusIndex;
  return {
    ...base,
    availableBounds: _getRowLabelBounds(
      base,
      rowIndex,
      firstCell.state,
      metrics,
    ),
    ..._getRoughGeometry(context, {
      box: {
        item: "capability-matrix",
        slotId: isFocused ? `focus.row.${row.id}` : "table.panel",
        fieldPath: isFocused ? ["focus"] : ["capabilities", rowIndex],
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

function _getLastColumnRightLimits(
  base: WrappedTextSlot,
  rowIndex: number,
  metrics: MatrixMetrics,
): number[] {
  const half = geometry.panel.halfStroke;
  const rowY = geometry.panel.y + rowIndex * geometry.panel.rowHeight;
  const panelInset = _getRoundedInset(
    base,
    geometry.panel.width,
    metrics.tableHeight,
    metrics.panelCorner,
    half,
    geometry.panel.y,
  );
  const limits = [geometry.panel.right - half - panelInset];
  if (metrics.focusKind === "row" && rowIndex === metrics.focusIndex) {
    const focusInset = _getRoundedInset(
      base,
      geometry.panel.width,
      geometry.panel.rowHeight,
      metrics.focusCorner,
      metrics.defaultHalfStroke,
      rowY,
    );
    limits.push(geometry.panel.right - metrics.defaultHalfStroke - focusInset);
  }
  return limits;
}

function _getCellRightLimit(
  base: WrappedTextSlot,
  rowIndex: number,
  optionIndex: number,
  colX: number,
  colFocusInset: number,
  nextCellState: CellState | undefined,
  metrics: MatrixMetrics,
): number {
  const half = geometry.panel.halfStroke;
  const isColFocused =
    metrics.focusKind === "column" && optionIndex === metrics.focusIndex;
  const sharedColStroke =
    metrics.focusKind === "column" &&
    (optionIndex === metrics.focusIndex ||
      optionIndex === metrics.focusIndex - 1)
      ? Math.max(half, metrics.defaultHalfStroke)
      : half;
  const rightEdge = colX + metrics.columnWidth;
  return Math.min(
    rightEdge - sharedColStroke,
    ...(nextCellState
      ? [
          rightEdge +
            24 +
            geometry.glyphBounds[nextCellState].left -
            metrics.defaultHalfStroke,
        ]
      : []),
    ...(isColFocused
      ? [rightEdge - metrics.defaultHalfStroke - colFocusInset]
      : []),
    ...(optionIndex === metrics.numOptions - 1
      ? _getLastColumnRightLimits(base, rowIndex, metrics)
      : []),
  );
}

function _getCellLeftLimit(
  state: CellState,
  optionIndex: number,
  colX: number,
  colFocusInset: number,
  metrics: MatrixMetrics,
): number {
  const half = geometry.panel.halfStroke;
  const isColFocused =
    metrics.focusKind === "column" && optionIndex === metrics.focusIndex;
  const sharedLeft =
    metrics.focusKind === "column" &&
    (optionIndex === metrics.focusIndex ||
      optionIndex === metrics.focusIndex + 1)
      ? Math.max(half, metrics.defaultHalfStroke)
      : half;
  return Math.max(
    colX + sharedLeft,
    colX + 24 + geometry.glyphBounds[state].right + metrics.defaultHalfStroke,
    isColFocused ? colX + metrics.defaultHalfStroke + colFocusInset : colX,
  );
}

function _getCellBounds(
  base: WrappedTextSlot,
  states: Readonly<{ current: CellState; next: CellState | undefined }>,
  rowIndex: number,
  optionIndex: number,
  metrics: MatrixMetrics,
) {
  const colX = geometry.columns.x + metrics.columnWidth * optionIndex;
  const rowY = geometry.panel.y + rowIndex * geometry.panel.rowHeight;
  const isColFocused =
    metrics.focusKind === "column" && optionIndex === metrics.focusIndex;
  const colFocusInset = isColFocused
    ? _getRoundedInset(
        base,
        metrics.columnWidth,
        metrics.tableHeight + 82,
        metrics.focusCorner,
        metrics.defaultHalfStroke,
        geometry.columns.focusTopY,
      )
    : 0;
  const left = _getCellLeftLimit(
    states.current,
    optionIndex,
    colX,
    colFocusInset,
    metrics,
  );
  const right = _getCellRightLimit(
    base,
    rowIndex,
    optionIndex,
    colX,
    colFocusInset,
    states.next,
    metrics,
  );
  const vertical = _getRowVerticalStrokes(rowIndex, optionIndex, metrics);
  return {
    x: left,
    y: rowY + vertical.top,
    width: right - left,
    height: geometry.panel.rowHeight - vertical.top - vertical.bottom,
  };
}

function _getCellRoughGeometry(
  context: Readonly<Context>,
  rowId: string,
  optionId: string,
  optionIndex: number,
  fieldPath: ReadonlyArray<string | number>,
  metrics: MatrixMetrics,
): Partial<WrappedTextSlot> {
  const isColFocused =
    metrics.focusKind === "column" && optionIndex === metrics.focusIndex;
  return _getRoughGeometry(context, {
    box: {
      item: "capability-matrix",
      slotId: isColFocused ? `focus.column.${optionId}` : "table.panel",
      fieldPath: isColFocused ? ["focus"] : fieldPath,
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

function _getCellStateForOption(
  row: Input["capabilities"][number],
  option: Input["options"][number] | undefined,
): CellState | undefined {
  return option
    ? row.cells.find((candidate) => {
        return candidate.optionId === option.id;
      })?.state
    : undefined;
}

function _getCellNoteSlot(
  context: Readonly<Context>,
  row: Input["capabilities"][number],
  rowIndex: number,
  optionIndex: number,
  metrics: MatrixMetrics,
): WrappedTextSlot {
  const option = context.input.options[optionIndex];
  const cellIndex = row.cells.findIndex((candidate) => {
    return candidate.optionId === option.id;
  });
  const cell = row.cells[cellIndex];
  const fieldPath = ["capabilities", rowIndex, "cells", cellIndex];
  const base: WrappedTextSlot = {
    ..._getSlot(
      context,
      [...fieldPath, "note"],
      cell.note,
      geometry.note(rowIndex, optionIndex, metrics.numOptions),
    ),
    slotId: `cells.${row.id}.${option.id}`,
  };
  const next = _getCellStateForOption(
    row,
    context.input.options[optionIndex + 1],
  );
  return {
    ...base,
    availableBounds: _getCellBounds(
      base,
      { current: cell.state, next },
      rowIndex,
      optionIndex,
      metrics,
    ),
    ..._getCellRoughGeometry(
      context,
      row.id,
      option.id,
      optionIndex,
      fieldPath,
      metrics,
    ),
  };
}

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
  state: CellState,
  index: number,
  defaultHalfStroke: number,
): Readonly<{ left: number; right: number }> {
  const { glyphStartX, strideX, states } = geometry.legendLayout;
  const left =
    glyphStartX +
    index * strideX +
    geometry.glyphBounds[state].right +
    defaultHalfStroke;
  const right =
    index + 1 < states.length
      ? glyphStartX +
        (index + 1) * strideX +
        geometry.glyphBounds[states[index + 1]].left -
        defaultHalfStroke
      : geometry.canvas.width;
  return { left, right };
}

function _getLegendSlot(
  context: Readonly<Context>,
  state: CellState,
  index: number,
  metrics: MatrixMetrics,
): WrappedTextSlot {
  const fieldPath = ["stateLabels", state];
  const base = _getSlot(
    context,
    fieldPath,
    context.input.stateLabels[state],
    geometry.legend(index),
  );
  const { left, right } = _getLegendHorizontalBounds(
    state,
    index,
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
    ..._getRoughGeometry(context, {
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

function _getLegendSlots(
  context: Readonly<Context>,
  metrics: MatrixMetrics,
): WrappedTextSlot[] {
  return geometry.legendLayout.states.map((state, index) => {
    return _getLegendSlot(context, state, index, metrics);
  });
}

/**
 * Declares every enabled CapabilityMatrix text slot and fixed local bounds
 * for `capabilityMatrixContract` and `CapabilityMatrix`.
 */
export function getMatrixTextSlots(
  context: Readonly<Context>,
): readonly TextSlot[] {
  const metrics = _getMetrics(context);
  const caption = _getCaptionSlot(context, metrics);
  const columns = context.input.options.map((option, index) => {
    return _getColumnSlot(context, option, index, metrics);
  });
  const headings = withStockTextClearance(
    [caption, ...columns],
    [
      {
        slotId: "caption",
        below: columns.map((slot) => {
          return slot.slotId;
        }),
      },
      ...columns.map((slot) => {
        return { slotId: slot.slotId, above: ["caption"] };
      }),
    ],
  );
  const rows = context.input.capabilities.flatMap((row, rowIndex) => {
    return [
      _getRowLabelSlot(context, row, rowIndex, metrics),
      ...(context.input.showNotes
        ? context.input.options.map((_, optionIndex) => {
            return _getCellNoteSlot(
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
  return [...headings, ...rows, ..._getLegendSlots(context, metrics)];
}
