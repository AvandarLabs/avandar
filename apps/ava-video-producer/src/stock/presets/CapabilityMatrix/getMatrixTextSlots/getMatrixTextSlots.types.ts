import type { StockTextSlotContext } from "../../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { Input } from "../CapabilityMatrix.schema";
import type { MatrixTextGeometry } from "../MatrixTextGeometry";

/**
 * Pure slot-producer context shared across the `getMatrixTextSlots/` internal
 * modules (`getMatrixHeadingSlots`, `getMatrixRowSlots`,
 * `getMatrixLegendSlots`, and `getMatrixSlotHelpers`).
 */
export type MatrixSlotContext = StockTextSlotContext<Input>;

/** Authored fixed placement geometry for any CapabilityMatrix text role. */
export type MatrixSlotShape =
  | typeof MatrixTextGeometry.caption
  | ReturnType<typeof MatrixTextGeometry.column>
  | ReturnType<typeof MatrixTextGeometry.row>
  | ReturnType<typeof MatrixTextGeometry.note>
  | ReturnType<typeof MatrixTextGeometry.legend>;

/** Categorical state for one CapabilityMatrix cell or legend item. */
export type MatrixCellState =
  Input["capabilities"][number]["cells"][number]["state"];

/**
 * Derived table dimensions, scaled stroke/corner widths, and resolved focus
 * index shared across the `getMatrixTextSlots/` internal modules.
 */
export type MatrixMetrics = Readonly<{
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
