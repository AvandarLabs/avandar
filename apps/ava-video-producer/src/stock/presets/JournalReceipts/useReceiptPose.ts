import { propEq } from "@avandar/utils";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getJournalGeometryFromFrame } from "./getJournalGeometryFromFrame";
import { TICKET } from "./getNotchedPath";
import { getTicketCenterFromFrame } from "./getTicketCenterFromFrame";
import {
  RECEIPT_WORDS_FRAMES,
  TRAVEL_FRAMES,
  UNFOLD_FRAMES,
} from "./journalTimingHelpers";
import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./JournalReceipts.schema";

/** Where a receipt is on one frame, and how much of it shows. */
export type ReceiptPose = {
  /** Its outline: a compact ticket on its way, its full size once open. */
  box: StockTextRectangle;
  /** The place it takes in its own note. */
  place: StockTextRectangle;
  wordsOpacity: number;
};

function _getBoxBetween({
  from,
  to,
  progress,
}: Readonly<{
  from: StockTextRectangle;
  to: StockTextRectangle;
  progress: number;
}>): StockTextRectangle {
  const mix = (field: "x" | "y" | "width" | "height"): number => {
    return from[field] + (to[field] - from[field]) * progress;
  };
  return {
    x: mix("x"),
    y: mix("y"),
    width: mix("width"),
    height: mix("height"),
  };
}

/** The steps after a receipt has docked: it opens, then shows its words. */
function useOpening({
  frame,
  dockAt,
}: Readonly<{ frame: number; dockAt: number }>): {
  opening: number;
  wordsOpacity: number;
} {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { easing } = motion.reveal;
  const openAt = dockAt + UNFOLD_FRAMES;
  return {
    opening: getSteadyProgress({
      frame,
      from: dockAt,
      to: dockAt + Math.min(UNFOLD_FRAMES, motion.scale(UNFOLD_FRAMES)),
      easing,
    }),
    wordsOpacity: getSteadyProgress({
      frame,
      from: openAt,
      to:
        openAt +
        Math.min(RECEIPT_WORDS_FRAMES, motion.scale(RECEIPT_WORDS_FRAMES)),
      easing,
    }),
  };
}

/** Follows one receipt from the pocket to its place in the note it names. */
export function useReceiptPose({
  receipt,
  input,
  frame,
  departAt,
}: Readonly<{
  receipt: Input["receipts"][number];
  input: Input;
  frame: number;
  departAt: number;
}>): ReceiptPose {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const direction = input.foldDirection;
  const note = getJournalGeometryFromFrame({
    index: input.entries.findIndex(propEq("id", receipt.entryId)),
    frame,
    direction,
    motion,
  });
  const center = getTicketCenterFromFrame({
    ...{ frame, departAt, direction, note, motion },
  });
  const { opening, wordsOpacity } = useOpening({
    frame,
    dockAt: departAt + TRAVEL_FRAMES,
  });
  const ticket = {
    x: center.x - TICKET.width / 2,
    y: center.y - TICKET.height / 2,
    ...TICKET,
  };
  const place = {
    x: note.receiptX,
    y: note.receiptY,
    width: note.receiptWidth,
    height: note.receiptHeight,
  };
  return {
    box: _getBoxBetween({ from: ticket, to: place, progress: opening }),
    place,
    wordsOpacity,
  };
}
