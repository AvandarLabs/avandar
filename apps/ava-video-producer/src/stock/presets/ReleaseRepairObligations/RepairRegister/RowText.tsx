import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import { getLastLineDepthFromLayout } from "../../../primitives/LabelInRoom/getLastLineDepthFromLayout";
import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { getRoomyLabelLayout } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  text: string;
  fit: TextFitHint;
  x: number;
  width: number;
  /** The middle of the row. */
  y: number;
  height: number;
  fontSize: FitTextSize;
};

const MOST_LINES = 3;
/** The height of capitals, in shares of the font size. */
const CAPITALS = 0.72;
/** The room kept free over and under the words, with the row's rule. */
const PADDING = 3;

/** Words around the middle of a row, on as many lines as they need. */
export function RowText({ y, height, ...label }: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const { text, width, fontSize } = label;
  const layout = getRoomyLabelLayout({
    text,
    width,
    fontSize,
    role,
    maxLines: MOST_LINES,
  });
  const depth = layout ? getLastLineDepthFromLayout(layout) : 0;
  const rise = Math.min(
    layout ? getLastBaselineRise(layout) : 0,
    height - 2 * PADDING - CAPITALS * fontSize - depth,
  );
  const baseline = y + (CAPITALS * fontSize - rise) / 2;
  // One line may hang a little under the middle, and more share the room.
  const top = y - height / 2 + PADDING + CAPITALS * fontSize;
  const lowest = y + height / 2 - PADDING - rise - depth;
  const place = Math.max(top, Math.min(baseline, lowest));
  return (
    <LabelInRoom
      {...label}
      y={place}
      bottom={place + rise + depth}
      maxLines={MOST_LINES}
    />
  );
}
