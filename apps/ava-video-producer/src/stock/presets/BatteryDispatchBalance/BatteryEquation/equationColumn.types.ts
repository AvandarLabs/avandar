import type { BatteryTerm } from "../batteryLedger/getBatteryLedgerFromFrame";

/** One term of the equation and the column it is written in. */
export type EquationColumn = {
  term: BatteryTerm;
  /** The column's left edge. */
  x: number;
  width: number;
};
