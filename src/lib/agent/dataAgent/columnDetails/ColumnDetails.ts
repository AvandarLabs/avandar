/**
 * How a column's stored values must be read before they can be compared.
 *
 * - `excel_serial_date`: day counts such as `45967`, as Excel stores dates.
 * - `text_date`: dates written as text in one `strptime` format. When a
 *   day-first and a month-first format both fit, `isDayMonthAmbiguous` is
 *   set and `format` is the month-first one.
 * - `text_number`: numbers stored in a text column.
 */
export type ColumnFormat =
  | { kind: "excel_serial_date" }
  | { kind: "text_date"; format: string; isDayMonthAmbiguous: boolean }
  | { kind: "text_number" };

/** What one column holds, read on this device. */
export type ColumnDetail = {
  name: string;
  /** Rows with a value. Blank text counts as empty. */
  filledCount: number;
  distinctCount: number;
  /** False when `distinctCount` is DuckDB's approximate count. */
  isDistinctExact: boolean;
  format?: ColumnFormat;
  /**
   * Every distinct value of a text column, as stored and in alphabetical
   * order. Set only when labels were asked for and the whole list is short
   * enough to read. A list is never partial.
   */
  labels?: readonly string[];
};

/** What the asked columns of one dataset hold. */
export type ColumnDetails = {
  rowCount: number;
  columns: readonly ColumnDetail[];
};

/** The longest label list that is read whole. */
export const MAX_COLUMN_LABELS = 30;
