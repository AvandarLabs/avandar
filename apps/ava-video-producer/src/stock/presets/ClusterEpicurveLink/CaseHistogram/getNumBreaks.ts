import { getTextLinesFromLayout } from "../../../primitives/FitText/wrapTextToLines";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";

function _getNumWords(text: string): number {
  return text.trim().split(/\s+/u).length;
}

/** How often the lines of a measured text break inside a word. */
export function getNumBreaks(layout: Readonly<StockTextLayout>): number {
  const numPieces = _getNumWords(getTextLinesFromLayout(layout).join(" "));
  return numPieces - _getNumWords(layout.slot.text);
}
