import { getTextLinesFromLayout } from "../../primitives/FitText/wrapTextToLines";
import { getLastBaselineRise } from "../../primitives/LabelInRoom/getLastBaselineRise";
import { getLastLineDepthFromLayout } from "../../primitives/LabelInRoom/getLastLineDepthFromLayout";
import { getPaintedWidthFromLayout } from "../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { getRoomyLabelLayout } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";

/** A label that stands on something, as far as it is painted. */
export type RaisedLabel = {
  /** The first baseline. */
  y: number;
  width: number;
  /** From the top of its letters to where it stands. */
  height: number;
  /** From the first baseline down to the last one. */
  rise: number;
  /** Whether its lines are few enough and break between words only. */
  isWhole: boolean;
};

/** The closest distance of lines, and the depth of tails, in type sizes. */
const CLOSEST_LINES = 1.3;
const TAILS = 0.25;

type GetRaisedLabelOptions = {
  text: string;
  width: number;
  maxLines: number;
  bottom: number;
  role: ResolvedTypeStyle;
  fontSize: FitTextSize;
};

/**
 * How a label is set that grows upward from what it stands on. It starts low
 * enough for the most lines it may have, as close as lines ever get.
 */
export function getRaisedLabel({
  bottom,
  maxLines,
  ...label
}: Readonly<GetRaisedLabelOptions>): RaisedLabel {
  const { fontSize, width } = label;
  const layout = getRoomyLabelLayout({ ...label, maxLines });
  const most = (maxLines - 1) * CLOSEST_LINES;
  const highest = bottom - fontSize * (most + TAILS);
  if (!layout) {
    const height = bottom - highest + fontSize;
    const rise = most * fontSize;
    return { y: highest, width, height, rise, isWhole: false };
  }
  const depth = getLastLineDepthFromLayout(layout);
  const words = label.text.trim().split(/\s+/u).join(" ");
  const y = Math.max(highest, bottom - depth - getLastBaselineRise(layout));
  return {
    y,
    // Letters that the theme sets apart move closer to stay in the column.
    width: Math.min(width, getPaintedWidthFromLayout(layout)),
    height: bottom - y + fontSize,
    rise: bottom - depth - y,
    isWhole: getTextLinesFromLayout(layout).join(" ") === words,
  };
}
