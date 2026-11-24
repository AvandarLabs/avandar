import { propEq } from "@avandar/utils";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import { MatrixTextGeometry as geometry } from "../MatrixTextGeometry";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../CapabilityMatrix.schema";
import type {
  MatrixCellState,
  MatrixMetrics,
  MatrixSlotContext,
  MatrixSlotShape,
} from "./getMatrixTextSlots.types";

type LabelSlotOptions = {
  context: Readonly<MatrixSlotContext>;
  path: ReadonlyArray<string | number>;
  text: string;
  shape: Readonly<MatrixSlotShape>;
};

/**
 * Builds one fixed-size wrapped text slot for `getMatrixHeadingSlots`,
 * `getMatrixRowSlots`, and `getMatrixLegendSlots`.
 */
export function getMatrixLabelSlot(
  options: Readonly<LabelSlotOptions>,
): WrappedTextSlot {
  const { context, path, text, shape } = options;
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

/**
 * Attaches rough-geometry diagnostics (box-first, then shape) for
 * `getMatrixHeadingSlots`, `getMatrixRowSlots`, and `getMatrixLegendSlots`.
 */
export function getMatrixRoughGeometry(
  context: Readonly<MatrixSlotContext>,
  neighbors: Readonly<{ box?: TextSlotIdentity; shape?: TextSlotIdentity }>,
): Partial<WrappedTextSlot> {
  if (neighbors.box && context.theme.semantic.sketch.box.roughness) {
    return {
      unsupportedGeometry: "rough-box",
      unsupportedGeometryField: "sketch.box",
      unsupportedNeighbors: [neighbors.box],
    };
  }
  if (neighbors.shape && context.theme.semantic.sketch.shape.roughness) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedGeometryField: "sketch.shape",
      unsupportedNeighbors: [neighbors.shape],
    };
  }
  return {};
}

/**
 * Computes derived table dimensions, scaled strokes/corners, and focus index
 * for `getMatrixTextSlots`.
 */
export function getMatrixMetrics(
  context: Readonly<MatrixSlotContext>,
): MatrixMetrics {
  const { input, theme } = context;
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const numOptions = input.options.length;
  const numRows = input.capabilities.length;
  const focusIndex =
    input.focus.kind === "row"
      ? input.capabilities.findIndex(propEq("id", input.focus.id))
      : input.focus.kind === "column"
        ? input.options.findIndex(propEq("id", input.focus.id))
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

/**
 * Computes top and bottom stroke insets for a row label or cell note inside
 * `getMatrixRowSlots`.
 */
export function getMatrixRowVerticalStrokes(
  rowIndex: number,
  optionIndex: number | undefined,
  metrics: MatrixMetrics,
): Readonly<{ top: number; bottom: number }> {
  const panelHalfStroke = geometry.panel.halfStroke;
  const top =
    metrics.focusKind === "row" &&
    (rowIndex === metrics.focusIndex || rowIndex === metrics.focusIndex + 1)
      ? Math.max(panelHalfStroke, metrics.defaultHalfStroke)
      : panelHalfStroke;
  const rowBottom =
    metrics.focusKind === "row" &&
    (rowIndex === metrics.focusIndex || rowIndex === metrics.focusIndex - 1)
      ? Math.max(panelHalfStroke, metrics.defaultHalfStroke)
      : panelHalfStroke;
  const columnBottom =
    optionIndex !== undefined &&
    metrics.focusKind === "column" &&
    optionIndex === metrics.focusIndex &&
    rowIndex === metrics.numRows - 1
      ? Math.max(panelHalfStroke, metrics.defaultHalfStroke)
      : panelHalfStroke;
  return { top, bottom: Math.max(rowBottom, columnBottom) };
}

/**
 * Looks up the categorical state for an optional column in a row, used by
 * `getMatrixRowSlots`.
 */
export function getMatrixCellStateForOption(
  row: Input["capabilities"][number],
  option: Input["options"][number] | undefined,
): MatrixCellState | undefined {
  return option
    ? row.cells.find(propEq("optionId", option.id))?.state
    : undefined;
}

/**
 * Returns the required categorical state for a validated row/option pair in
 * `getMatrixRowSlots`, throwing explicitly if the schema invariant is broken.
 */
export function getRequiredMatrixCellState(
  row: Input["capabilities"][number],
  option: Input["options"][number],
): MatrixCellState {
  const state = getMatrixCellStateForOption(row, option);
  if (!state) {
    throw new Error(
      `Missing capability cell for row ${row.id} and option ${option.id}`,
    );
  }
  return state;
}
