import { STAGE } from "./layout/layout.constants";
import type { Input } from "./RepeatingBlocksToTable.schema";

/** Wide enough for the longest value of a section on one line. */
export const SECTION_WIDTH = 366;
/** Where the table starts. */
export const TABLE_LEFT = 432;
/** How wide the names of the rows are set. */
export const NAME_WIDTH = 104;
/** Between the side of a card and the words on it. */
export const CARD_PAD = 8;
/** Between a box and the words in it, or the card around it. */
export const BOX_PAD = 5;
/** Between the top or bottom of a box and several lines of words in it. */
export const LINES_PAD = 4;

/** How wide each column of cells is. */
export function getWrappedColumnWidth({ fields }: Readonly<Input>): number {
  return (STAGE.right - TABLE_LEFT - NAME_WIDTH) / fields.length;
}
