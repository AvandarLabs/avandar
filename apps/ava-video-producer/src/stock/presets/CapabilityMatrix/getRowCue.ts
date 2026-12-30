/** Frame the caption appears on. */
export const CAPTION_CUE = 12;
/** Frame the option headings and the empty table appear on. */
export const TABLE_CUE = 18;
/** Frame the key appears on, before the first state is shown. */
export const KEY_CUE = 20;
/** Frame the caption, the table and the key have settled by. */
export const SETUP_END = 35;
/** Frame the first row appears on. */
export const ROWS_CUE = 36;
/** Frames all rows share in equal parts. */
const ROWS_LENGTH = 70;
/** Frame the tick is gone on and the focus frame appears on. */
export const FOCUS_CUE = ROWS_CUE + ROWS_LENGTH;
/** Frame the focus frame has settled by. */
export const FOCUS_END = 128;

/**
 * Frame a row appears on. The table always takes the same time, so few rows
 * stay up for longer each. The row and the tick beside it both read it.
 */
export function getRowCue({
  index,
  numRows,
}: Readonly<{ index: number; numRows: number }>): number {
  return ROWS_CUE + (index * ROWS_LENGTH) / numRows;
}
