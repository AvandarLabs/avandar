import type { StockTextRectangle } from "../contracts/stockTextLayout/stockTextLayout.types";

/** Returns the intersection of two text rectangles clamped to `0.01` px. */
export function getIntersectedStockBounds(
  first: Readonly<StockTextRectangle>,
  second: Readonly<StockTextRectangle>,
): StockTextRectangle {
  const left = Math.max(first.x, second.x);
  const top = Math.max(first.y, second.y);
  const right = Math.min(first.x + first.width, second.x + second.width);
  const bottom = Math.min(first.y + first.height, second.y + second.height);
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}
