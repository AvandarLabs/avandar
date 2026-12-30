import { LETTER_MIDDLE, LETTER_REACH } from "./ballotCopy.constants";
import { getLineHeightInRoom } from "./getLineHeightInRoom";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";

/** Bare canvas kept between a text and the edges around it. */
const EDGE_CLEARANCE = 1;

type GetCenteredTextLayoutOptions = {
  top: number;
  height: number;
  fontSize: number;
  numLines: number;
  role: ResolvedTypeStyle;
};

/** First baseline and line height of a text centered between two edges. */
export function getCenteredTextLayout({
  top,
  height,
  fontSize,
  numLines,
  role,
}: Readonly<GetCenteredTextLayoutOptions>): { y: number; lineHeight: number } {
  const gaps = (numLines - 1) * fontSize;
  const lineHeight = getLineHeightInRoom({
    lineHeight: role.lineHeight,
    gaps,
    room:
      height -
      2 * EDGE_CLEARANCE -
      (LETTER_REACH.above + LETTER_REACH.below) * fontSize,
  });
  return {
    y: top + (height - gaps * lineHeight) / 2 + LETTER_MIDDLE * fontSize,
    lineHeight,
  };
}
