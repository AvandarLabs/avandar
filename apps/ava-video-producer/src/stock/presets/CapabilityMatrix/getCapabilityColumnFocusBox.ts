import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";

type Options = {
  x: number;
  width: number;
  tableHeight: number;
  radius: number;
};

/** Shares the column outline drawn by CapabilityFocus with CapabilityColumn. */
export function getCapabilityColumnFocusBox({
  x,
  width,
  tableHeight,
  radius,
}: Readonly<Options>): StockTextRectangle & { rx: number } {
  return { x, y: 94, width, height: tableHeight + 82, rx: radius };
}

/** Base outline radius shared by CapabilityFocus and CapabilityColumn. */
export const CAPABILITY_FOCUS_CORNER = 7;
