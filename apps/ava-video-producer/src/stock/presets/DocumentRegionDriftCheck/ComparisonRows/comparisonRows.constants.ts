import { COLUMN_WIDTH, COLUMN_X } from "../driftLayout.constants";
import type { Box, RowName, Side } from "../driftLayout.constants";

const CELL_HEIGHT = 48;
/** The top of each row, under the name of the region. */
const ROW_Y: Record<RowName, number> = { header: 434, fingerprint: 490 };

/** The name of each row. No input can change these words. */
export const ROW_NAMES: Record<RowName, string> = {
  header: "Header",
  fingerprint: "Fingerprint",
};
/** From the side of a cell to its words. */
export const CELL_PADDING = 8;
/** The room of a row's name from the top of its cell. */
export const NAME_ROOM: {
  /** The baseline. */
  y: number;
  /** Where its letters end. */
  bottom: number;
  /** The width of its column. */
  width: number;
  /** The most lines it takes. */
  maxLines: number;
} = {
  ...{ y: 16, bottom: 20, maxLines: 1 },
  width: COLUMN_WIDTH - 2 * CELL_PADDING,
};
/** The baseline of a value from the top of its cell. */
export const VALUE_Y = 39;
/** The largest a value may be to stay clear of the name over it. */
export const MOST_VALUE_SIZE = 18;
/** The sign between the two cells of a row. */
export const SIGN: {
  /** Its center, halfway between the cells. */
  x: number;
  /** Its radius. */
  r: number;
} = { x: (COLUMN_X.saved + COLUMN_WIDTH + COLUMN_X.current) / 2, r: 15 };

/** The cell a row has under a page. */
export function getCellBox({
  row,
  side,
}: Readonly<{ row: RowName; side: Side }>): Box {
  return {
    ...{ x: COLUMN_X[side], y: ROW_Y[row] },
    ...{ width: COLUMN_WIDTH, height: CELL_HEIGHT },
  };
}
