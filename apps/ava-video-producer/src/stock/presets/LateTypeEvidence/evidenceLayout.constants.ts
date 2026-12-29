/** The two columns of the table, each with one cell for every value. */
export const COLUMN = {
  /** Left edge of the cells that hold the original values. */
  source: 64,
  /** Left edge of the cells that the copies end in. */
  result: 540,
  /** Top of the first row. */
  top: 225,
  /** From one row to the next. */
  pitch: 50,
  /** Of a cell. */
  width: 330,
  /** Of a cell. */
  height: 42,
} as const;

/** Where the card of a copy sets out: beside its original, never on it. */
export const COPY_START = 402;

/** The bracket stands left of the column, where no copy ever passes. */
export const BRACKET = {
  /** Where its two ends stop, short of the cells. */
  x: 56,
  /** From its ends to its back. */
  width: 14,
} as const;

/** From the edge of a cell to its value. */
export const VALUE_INSET = 24;

/** The top of a row's cells. */
export function getRowTop(index: number): number {
  return COLUMN.top + index * COLUMN.pitch;
}
