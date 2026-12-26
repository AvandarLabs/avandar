import { getTextLinesFromLayout } from "../../primitives/FitText/wrapTextToLines";
import { getLastBaselineRise } from "../../primitives/LabelInRoom/getLastBaselineRise";
import { getPaintedWidthFromLayout } from "../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { getRoomySizes } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { getLabelLayout } from "./getLabelLayout";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";

/** The room of a label that stands on a line and grows up from it. */
export type RaisedRoom = {
  text: string;
  width: number;
  maxLines: number;
  /** The highest its letters may reach. */
  top: number;
  /** The baseline of its last line in the smallest type. */
  restY: number;
};

/** Where and how large a label is set so that it stands on its line. */
export type RaisedLabel = {
  fontSize: FitTextSize;
  /** The first baseline. */
  y: number;
  bottom: number;
  paintedWidth: number;
  numLines: number;
  /** Whether it fits its room without a broken word. */
  isWhole: boolean;
};

/** How far letters reach over a baseline, and under it, by type size. */
const LETTERS = { above: 0.785, below: 0.25 };
const SMALLEST_TYPE = 12;

type Options = {
  role: ResolvedTypeStyle;
  /** The size the theme names. A label that has no room for it is smaller. */
  themeSize: number;
  room: RaisedRoom;
};

function _getLabel({
  role,
  fontSize,
  room: { text, width, maxLines, top, restY: smallRestY },
}: Readonly<Omit<Options, "themeSize"> & { fontSize: FitTextSize }>):
  | RaisedLabel
  | undefined {
  const highest = top + LETTERS.above * fontSize;
  // Larger letters stand higher, so that they hang no lower than small ones.
  const bottom = smallRestY + LETTERS.below * SMALLEST_TYPE;
  const restY = bottom - LETTERS.below * fontSize;
  const layout = getLabelLayout({
    ...{ role, text, width, maxLines, fontSize, bottom },
    x: 0,
    y: Math.min(highest, restY),
  });
  if (!layout) {
    return undefined;
  }
  const lines = getTextLinesFromLayout(layout);
  const y = restY - getLastBaselineRise(layout);
  const words = text.trim().split(/\s+/u).join(" ");
  return {
    ...{ fontSize, y, bottom },
    paintedWidth: getPaintedWidthFromLayout(layout),
    numLines: lines.length,
    isWhole: y >= highest - 1e-6 && lines.join(" ") === words,
  };
}

/**
 * A label at the largest size up to the theme's own at which it stands on its
 * line with whole words and under the top of its room, and at the smallest
 * one if there is none. Undefined when no size can be set.
 */
export function getRaisedLabelFromRoom({
  role,
  themeSize,
  room,
}: Readonly<Options>): RaisedLabel | undefined {
  const labels = getRoomySizes(themeSize).flatMap((fontSize) => {
    const label = _getLabel({ role, fontSize, room });
    return label ? [label] : [];
  });
  return (
    labels.find(({ isWhole }) => {
      return isWhole;
    }) ?? labels[labels.length - 1]
  );
}
