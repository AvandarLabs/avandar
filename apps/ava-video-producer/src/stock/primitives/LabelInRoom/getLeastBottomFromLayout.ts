import { getLastLineDepthFromLayout } from "./getLastLineDepthFromLayout";
import { getLetterReachFromLayout } from "./getLetterReachFromLayout";
import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";

/**
 * The line height every layout must keep room for, on as many lines as a label
 * allows. It is also what a theme that names none gets from the text painters.
 */
export const LEAST_LINE_HEIGHT = 1.3;

/**
 * How far down a measured label reaches with its lines as close as they may
 * come: at 1.3, or at the theme's line height if that is closer. A label that
 * ends below its room even so has more lines than there is room for.
 */
export function getLeastBottomFromLayout(
  layout: Readonly<StockTextLayout>,
): number {
  const { y, fontSize, role } = layout.slot;
  const { lineHeight = LEAST_LINE_HEIGHT } = role;
  const { numLines } = getLetterReachFromLayout(layout);
  return (
    y +
    Math.max(0, numLines - 1) *
      fontSize *
      Math.min(lineHeight, LEAST_LINE_HEIGHT) +
    getLastLineDepthFromLayout(layout)
  );
}
