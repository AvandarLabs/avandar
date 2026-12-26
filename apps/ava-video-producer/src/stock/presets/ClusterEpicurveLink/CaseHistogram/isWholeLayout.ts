import { getTextLinesFromLayout } from "../../../primitives/FitText/wrapTextToLines";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";

/** Whether the lines of a measured text break only between its words. */
export function isWholeLayout(layout: Readonly<StockTextLayout>): boolean {
  const words = layout.slot.text.trim().split(/\s+/u).join(" ");
  return getTextLinesFromLayout(layout).join(" ") === words;
}
