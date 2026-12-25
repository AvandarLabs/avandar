import { getTextLinesFromLayout } from "../../../primitives/FitText/wrapTextToLines";
import { getPaintedWidthFromLayout } from "../../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { getRoomyLabelLayout } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { REUNION_PLACES } from "../reunionPlaces.constants";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";

/** The width of a name that leaves a space to the names beside it. */
export const NAME_WIDTH: number = REUNION_PLACES.spacing - 4;
/** The widest a line may be painted before it is too near to its neighbor. */
const WIDEST_LINE = REUNION_PLACES.spacing - 2;
/** Larger widths to break a name at, for words that are painted narrower. */
const WIDTHS = [84, 88, 92, 96, 100, 104, 108, 112];

/**
 * The width to break a name at. Classic lines are broken by an estimate with
 * room to spare, which cuts long words that have room as they are painted. A
 * name with such a word gets the least width that keeps its words whole and
 * its painted lines apart from the names beside it.
 */
export function getNameWidthFromText({
  text,
  role,
  fontSize,
}: Readonly<{
  text: string;
  role: ResolvedTypeStyle;
  fontSize: FitTextSize;
}>): number {
  const words = text.trim().split(/\s+/u).join(" ");
  const whole = [NAME_WIDTH, ...WIDTHS].find((width) => {
    const layout = getRoomyLabelLayout({ text, role, fontSize, width });
    return (
      layout !== undefined &&
      getTextLinesFromLayout(layout).join(" ") === words &&
      getPaintedWidthFromLayout(layout) <= WIDEST_LINE
    );
  });
  return whole ?? NAME_WIDTH;
}
