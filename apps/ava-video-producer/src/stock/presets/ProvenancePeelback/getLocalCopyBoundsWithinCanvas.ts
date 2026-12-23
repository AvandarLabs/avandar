import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";

/**
 * Clips copy to the canvas in local coordinates. CitationTab,
 * ProvenanceSummary and getSourceCopyBounds supply their painted origins.
 */
export function getLocalCopyBoundsWithinCanvas(
  box: Readonly<StockTextRectangle>,
  origin: Readonly<Pick<StockTextRectangle, "x" | "y">>,
): StockTextRectangle {
  const x = Math.max(box.x, -origin.x);
  const y = Math.max(box.y, -origin.y);
  const right = Math.min(box.x + box.width, STOCK_TEXT_CANVAS.width - origin.x);
  const bottom = Math.min(
    box.y + box.height,
    STOCK_TEXT_CANVAS.height - origin.y,
  );
  return {
    x,
    y,
    width: right - x,
    height: bottom - y,
  };
}
