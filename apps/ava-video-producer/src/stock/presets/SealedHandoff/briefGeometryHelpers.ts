import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";

/** The brief's sheet once it is all the way in, in the envelope's place. */
export const SHEET: Readonly<StockTextRectangle> = {
  x: 24,
  y: 16,
  width: 488,
  height: 246,
};

/** The left edge every line of the brief starts at. */
export const LINE_X = 36;
/** The size every line is set in. */
export const LINE_SIZE = 14;
/** The first baseline under the sheet's upper edge. */
const FIRST_BASELINE = 24;
/** The distance from one line of the brief to the next. */
const LINE_PITCH = 48;
/** How far a line that breaks in two may reach under its first baseline. */
const LINE_DEPTH = 30;

/**
 * Where one line of the brief stands on a sheet, and where its room ends. Use
 * it to paint the line and to tell whether a flap covers it.
 */
export function getBriefLineRoom({
  index,
  sheetY,
}: Readonly<{ index: number; sheetY: number }>): {
  /** The line's first baseline. */
  y: number;
  /** Where the room under the line ends. */
  bottom: number;
} {
  const y = sheetY + FIRST_BASELINE + index * LINE_PITCH;
  return { y, bottom: y + LINE_DEPTH };
}

/** What a line on a sheet has to stay inside of: the sheet without its edge. */
export function getSheetBounds(sheetY: number): StockTextRectangle {
  return {
    x: SHEET.x + 0.5,
    y: sheetY + 0.5,
    width: SHEET.width - 1,
    height: SHEET.height - 1,
  };
}
