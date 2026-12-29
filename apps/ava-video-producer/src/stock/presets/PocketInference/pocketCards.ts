import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";

/** The model cartridge, once it sits in its socket. */
export const CARTRIDGE: Readonly<StockTextRectangle> = {
  x: 202,
  y: 130,
  width: 556,
  height: 72,
};
/** The writing area that holds the instruction. */
export const INSTRUCTION_CARD: Readonly<StockTextRectangle> = {
  x: 202,
  y: 228,
  width: 556,
  height: 94,
};
/** The writing area that holds the response. */
export const RESPONSE_CARD: Readonly<StockTextRectangle> = {
  x: 202,
  y: 336,
  width: 556,
  height: 142,
};
