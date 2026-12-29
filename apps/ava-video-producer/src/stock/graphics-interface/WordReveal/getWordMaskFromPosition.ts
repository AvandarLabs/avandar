import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { PositionedWord } from "./WordReveal.types";

/** The stationary clip shared by the moving word and its settled fit check. */
export function getWordMaskFromPosition({
  x,
  y,
  size,
  width,
}: PositionedWord): StockTextRectangle {
  return { x: x - 2, y: y - size, width, height: size + 8 };
}
