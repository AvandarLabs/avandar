import { getTextLinesFromLayout } from "../../primitives/FitText/wrapTextToLines";
import { getPaintedWidthFromLayout } from "../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { getRoomyLabelLayout } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";

/** A label as the theme sets it. */
export type MeasuredLabel = {
  /** How wide it is painted, with the theme's letter spacing. */
  width: number;
  /** The narrowest room in which it is not broken into more lines. */
  roomWidth: number;
  numLines: number;
};

/** Measures a label at a type size, wrapped in a column or on one line. */
export type LabelMeasure = (
  options: Readonly<{ text: string; fontSize: FitTextSize; width?: number }>,
) => MeasuredLabel;

/** Keeps a label from being broken in a room of exactly its own width. */
const ROUNDING = 1;
/** Wider than any label, and narrower than the stage. */
const ONE_LINE = 940;
/** A label that the theme cannot set, not even on several lines. */
const UNKNOWN: MeasuredLabel = {
  width: ONE_LINE,
  roomWidth: ONE_LINE,
  numLines: 1,
};

/**
 * Measures labels in a theme's data type, for columns that are as wide as
 * their longest label.
 */
export function makeLabelMeasure(role: ResolvedTypeStyle): LabelMeasure {
  return ({ text, fontSize, width = ONE_LINE }) => {
    const layout = getRoomyLabelLayout({ text, width, role, fontSize });
    if (!layout) {
      return UNKNOWN;
    }
    const paintedWidth = getPaintedWidthFromLayout(layout);
    return {
      width: paintedWidth,
      roomWidth: Math.max(paintedWidth, layout.width) + ROUNDING,
      numLines: getTextLinesFromLayout(layout).length,
    };
  };
}
