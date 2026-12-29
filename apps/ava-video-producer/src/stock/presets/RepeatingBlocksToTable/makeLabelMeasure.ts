import { getTextLinesFromLayout } from "../../primitives/FitText/wrapTextToLines";
import { getPaintedWidthFromLayout } from "../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { getRoomyLabelLayout } from "../../primitives/RoomyLabel/roomyLabelHelpers";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { LabelSpan } from "./layout/layout.types";

/** A label as the theme sets it. */
export type MeasuredLabel = LabelSpan & {
  numLines: number;
  /** Whether all of its words are in one piece. */
  isWhole: boolean;
};

type MeasureOptions = {
  text: string;
  fontSize: FitTextSize;
  /** The column it is wrapped in, or none for a label on one line. */
  width?: number;
};

/** Measures a label, or returns undefined if the theme cannot set it. */
export type LabelMeasure = (
  options: Readonly<MeasureOptions>,
) => MeasuredLabel | undefined;

/** Keeps a label from being broken in a room of exactly its own width. */
const ROUNDING = 1;

/** Wider than any label, and narrower than the stage. */
const ONE_LINE = 940;

/**
 * Measures labels in a theme's data type, for a layout that depends on how
 * wide its words are.
 */
export function makeLabelMeasure(role: ResolvedTypeStyle): LabelMeasure {
  return ({ text, fontSize, width = ONE_LINE }) => {
    const layout = getRoomyLabelLayout({ text, width, role, fontSize });
    if (!layout) {
      return undefined;
    }
    const lines = getTextLinesFromLayout(layout);
    const paintedWidth = getPaintedWidthFromLayout(layout);
    return {
      width: paintedWidth,
      roomWidth: Math.max(paintedWidth, layout.width) + ROUNDING,
      numLines: lines.length,
      isWhole: lines.join(" ") === text.trim().split(/\s+/u).join(" "),
    };
  };
}
