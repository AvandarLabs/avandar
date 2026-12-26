import { propEq } from "@avandar/utils";
import { getCardInBlock } from "./blockBoxHelpers";
import { CARD, GROUP, PLAN, RESULT, WAITING } from "./boundaryLayout.constants";
import { getRaisedLabel } from "./getRaisedLabel";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { ProtectedLabelPlace } from "./getProtectedLabelPlace";
import type { Input } from "./ProtectedWorkBoundary.schema";

/** Where the words of the result are, and the line from the card to them. */
export type ResultPlace = {
  x: number;
  y: number;
  /** The column they are set in. */
  column: number;
  bottom: number;
  line: { x1: number; y1: number; x2: number; y2: number };
};

type Options = {
  input: Input;
  role: ResolvedTypeStyle;
  fontSize: FitTextSize;
};

/** From the side of a card to the line that goes up from it. */
const LINE_INSET = 8;
/** From the start of the words to that line. */
const LINE_INDENT = 6;
/** From the ends of a line to what it joins. */
const LINE_GAP = { card: 4, words: 6, above: 2 };
/** From the middle of a line of text to its baseline. */
const BASELINE = 4;

/** The words of a request that waits: to the right of its place. */
export function getDeferredPlace({
  width: cardWidth,
  ...type
}: Omit<Options, "input"> &
  Readonly<{ text: string; width: number }>): ResultPlace {
  const { x: left, margin } = WAITING;
  const right = left + cardWidth + 2 * margin;
  const x = right + RESULT.gap;
  const middle = CARD.laneY + CARD.height / 2;
  const bottom = CARD.laneY + CARD.height;
  const { y, rise } = getRaisedLabel({
    ...type,
    width: RESULT.width,
    maxLines: RESULT.maxLines,
    bottom,
  });
  const centered = middle + BASELINE - rise / 2;
  return {
    x,
    y: Math.min(y, Math.max(RESULT.top + type.fontSize, centered)),
    column: RESULT.width,
    bottom,
    line: {
      x1: right + LINE_GAP.card,
      y1: middle,
      x2: x - LINE_GAP.words,
      y2: middle,
    },
  };
}

/**
 * The words of a request that was moved: over its block. They go over the
 * label of the protected blocks where that reaches as far as the block does.
 */
export function getMovedPlace({
  input: { slots, request, labels },
  label,
  ...type
}: Readonly<Options & Readonly<{ label: ProtectedLabelPlace }>>): ResultPlace {
  const card = getCardInBlock({
    index: slots.findIndex(propEq("id", request.agreedSlotId ?? "")),
    numBlocks: slots.length,
  });
  const [start, end] = [card.x + LINE_INSET, card.x + card.width - LINE_INSET];
  const isStartTaken =
    label.left - RESULT.clearance < start &&
    start < label.right + RESULT.clearance;
  const lineX = isStartTaken ? end : start;
  const room = {
    ...type,
    text: labels.rescheduled,
    width: Math.max(card.width, RESULT.narrowest),
    maxLines: RESULT.maxLines,
  };
  const low = { ...room, bottom: PLAN.y - GROUP.label };
  const { width } = getRaisedLabel(low);
  const x = Math.min(lineX - LINE_INDENT, PLAN.right - width);
  const isLabelNear =
    x < label.right + RESULT.clearance &&
    x + width > label.left - RESULT.clearance;
  const bottom = isLabelNear ? label.top - RESULT.clearance : low.bottom;
  return {
    x,
    y: getRaisedLabel({ ...low, bottom }).y,
    column: room.width,
    bottom,
    line: {
      x1: lineX,
      y1: card.y,
      x2: lineX,
      y2: bottom + LINE_GAP.above,
    },
  };
}
