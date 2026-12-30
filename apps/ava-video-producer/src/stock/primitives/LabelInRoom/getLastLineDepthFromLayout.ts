import { getLetterReachFromLayout } from "./getLetterReachFromLayout";
import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";

/** The characters of printable ASCII that hang under the baseline in Arial. */
const ARIAL_TAILS = /[$(),;@Q[\]_gjpqy{|}]/;
/** How far the edge of any other one dips under it, such as a round "o". */
const ARIAL_DIP = 0.03;

/**
 * How far the last line of a measured text hangs under its baseline. Capitals
 * need next to nothing there and a "g" a fifth of the type size. Read by
 * `getTypeStyleWithRoom`, so a label only gives up some of its line height
 * when its own letters need the room.
 */
export function getLastLineDepthFromLayout(
  layout: Readonly<StockTextLayout>,
): number {
  const { below } = getLetterReachFromLayout(layout);
  if (layout.profile !== "classic" || layout.slot.role.fontId !== "arial") {
    return below;
  }
  const lastLine = layout.lines[layout.lines.length - 1] ?? "";
  return /^[\x20-\x7e]*$/.test(lastLine) && !ARIAL_TAILS.test(lastLine)
    ? ARIAL_DIP * layout.slot.fontSize
    : below;
}
