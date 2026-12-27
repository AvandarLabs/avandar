import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Top edge of the table under the headings. */
const TABLE_TOP = 176;
/** Top edge of the frame, between a caption of two lines and the heading. */
const FOCUS_TOP = 88;

/** Shares the column outline drawn by CapabilityFocus with CapabilityColumn. */
export function getCapabilityColumnFocusBox({
  x,
  width,
  tableHeight,
  radius,
}: Readonly<{
  x: number;
  width: number;
  tableHeight: number;
  radius: number;
}>): StockTextRectangle & { rx: number } {
  const height = TABLE_TOP + tableHeight - FOCUS_TOP;
  return { x, y: FOCUS_TOP, width, height, rx: radius };
}

/** Base outline radius shared by CapabilityFocus and CapabilityColumn. */
export const CAPABILITY_FOCUS_CORNER = 7;
