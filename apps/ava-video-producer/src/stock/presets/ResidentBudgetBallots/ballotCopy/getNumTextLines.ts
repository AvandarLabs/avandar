import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import {
  getTextLinesFromLayout,
  type FitTextSize,
} from "../../../primitives/FitText/wrapTextToLines";
import { getWrappedSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";

type GetNumTextLinesOptions = {
  text: string;
  role: ResolvedTypeStyle;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
};

/**
 * Lines a text takes in its column under the theme's own type. The distance
 * between lines does not change the count, so callers can choose it after.
 */
export function getNumTextLines({
  text,
  role,
  width,
  fontSize,
  maxLines,
}: Readonly<GetNumTextLinesOptions>): number {
  const measured = getStockTextLayoutFromSlot(
    getWrappedSlotFromHint({
      text,
      role,
      width,
      fontSize,
      maxLines,
      item: "resident-budget-ballots",
      tokenPath: "text.graphic.data",
      x: 0,
      y: 0,
      normalizeWhitespace: true,
      breakLongWords: true,
    }),
  );
  // Text no font can draw is reported where it paints, not here.
  return measured.ok
    ? Math.max(1, getTextLinesFromLayout(measured.value).length)
    : 1;
}
