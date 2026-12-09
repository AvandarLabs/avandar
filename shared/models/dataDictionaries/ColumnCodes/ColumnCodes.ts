/* oxlint-disable typescript/no-namespace, import/export */
import type {
  ColumnCodePair,
  ColumnCodesContext,
  ColumnCodesRows,
  ColumnCodesT,
} from "$/models/dataDictionaries/ColumnCodes/ColumnCodes.types.ts";

export { ColumnCodesModule as ColumnCodes } from "$/models/dataDictionaries/ColumnCodes/ColumnCodesModule/ColumnCodesModule.ts";

/** Public namespace for what a dictionary says about one bound column. */
export namespace ColumnCodes {
  /** Public type for t. */
  export type T = ColumnCodesT;
  /** Public type for pair. */
  export type Pair = ColumnCodePair;
  /** Public type for context. */
  export type Context = ColumnCodesContext;
  /** Public type for rows. */
  export type Rows = ColumnCodesRows;
}
