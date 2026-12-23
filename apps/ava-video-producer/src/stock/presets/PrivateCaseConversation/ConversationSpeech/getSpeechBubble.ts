import { getLetterReachFromLayout } from "../../../primitives/LabelInRoom/getLetterReachFromLayout";
import { getPaintedWidthFromLayout } from "../../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";

/** The highest a bubble may reach, under the room's name. */
export const SPEECH_TOP = 102;
/** The least depth every bubble has room to reach down to. */
export const SPEECH_BOTTOM = 188;
const TAIL = { halfWidth: 7, height: 11 };
/** Between the outline and the letters. */
export const SPEECH_PADDING = {
  /** On either side of the text. */
  x: 10,
  /** Over and under the text. */
  y: 6,
};
const MIN_WIDTH = 52;
/** A rounder corner would cut into the first and last letters. */
const MAX_RADIUS = 14;
/** The distance of lines a theme that names none gets. */
const DEFAULT_LINE_HEIGHT = 1.3;

/** A bubble's outline, and the middle of its text's first baseline. */
export type SpeechBubble = { d: string; textX: number; textY: number };

type Outline = {
  left: number;
  right: number;
  top: number;
  bottom: number;
  radius: number;
  speaker: { x: number; tailY: number };
};

/** A box with round corners and a tail down to the speaker. */
function _getOutline({
  left,
  right,
  top,
  bottom,
  radius,
  speaker,
}: Readonly<Outline>): string {
  return [
    `M${left + radius} ${top}`,
    `H${right - radius}`,
    `Q${right} ${top} ${right} ${top + radius}`,
    `V${bottom - radius}`,
    `Q${right} ${bottom} ${right - radius} ${bottom}`,
    `H${speaker.x + TAIL.halfWidth}`,
    `L${speaker.x} ${speaker.tailY}`,
    `L${speaker.x - TAIL.halfWidth} ${bottom}`,
    `H${left + radius}`,
    `Q${left} ${bottom} ${left} ${bottom - radius}`,
    `V${top + radius}`,
    `Q${left} ${top} ${left + radius} ${top}`,
    "Z",
  ].join(" ");
}

/**
 * Draws a bubble around a measured text, over its speaker. A longer text makes
 * the bubble grow upward and to the sides, while its tail stays put. Read by
 * `SpeechBubbleText`.
 */
export function getSpeechBubble({
  fitted,
  speaker,
  sides,
  corner,
}: Readonly<{
  /** The measured text. */
  fitted: StockTextLayout;
  /** The speaker's place, and how far down the tail reaches. */
  speaker: { x: number; tailY: number };
  /** The room the bubble has from side to side. */
  sides: { left: number; right: number };
  /** The theme's corner, before it is held to what the bubble allows. */
  corner: number;
}>): SpeechBubble {
  const { slot } = fitted;
  const textWidth = getPaintedWidthFromLayout(fitted);
  const { above, below, numLines } = getLetterReachFromLayout(fitted);
  const lineDistance =
    slot.fontSize * (slot.role.lineHeight ?? DEFAULT_LINE_HEIGHT);
  const bottom = speaker.tailY - TAIL.height;
  const textY =
    bottom - SPEECH_PADDING.y - below - lineDistance * (numLines - 1);
  const top = textY - above - SPEECH_PADDING.y;
  const width = Math.max(MIN_WIDTH, textWidth + 2 * SPEECH_PADDING.x);
  const left = Math.max(
    sides.left,
    Math.min(speaker.x - width / 2, sides.right - width),
  );
  const right = left + width;
  const radius = Math.max(0, Math.min(corner, MAX_RADIUS, (bottom - top) / 2));
  return {
    d: _getOutline({ left, right, top, bottom, radius, speaker }),
    textX: left + width / 2,
    textY,
  };
}
