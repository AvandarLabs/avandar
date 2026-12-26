import type { Input } from "./JournalReceipts.schema";

/** A receipt on its way, small enough for the lanes between the notes. */
export const TICKET: Readonly<{
  /** Its reach along the stage's width. */
  width: number;
  /** Its reach along the stage's height. */
  height: number;
}> = { width: 28, height: 24 };

/** How far the notch in a note and in its receipt cuts in. */
const NOTCH = { half: 4, depth: 6 };

/**
 * The outline of a note, of a receipt or of a ticket, from its upper left
 * corner. All three have the same notch on the side a receipt comes in on, so
 * that they line up when it docks.
 */
export function getNotchedPath({
  width,
  height,
  direction,
}: Readonly<{
  width: number;
  height: number;
  direction: Input["foldDirection"];
}>): string {
  const { half, depth } = NOTCH;
  if (direction === "horizontal") {
    const side = width / 2 - half;
    return `M0 0 h${width} v${height} h${-side} l${-half} ${-depth} l${-half} ${depth} h${-side} z`;
  }
  const side = height / 2 - half;
  return `M0 0 h${width} v${side} l${-depth} ${half} l${depth} ${half} v${side} h${-width} z`;
}
