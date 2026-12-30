import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** The last frame the journal is folded and the connection is missing. */
export const OPEN_CUE = 36;
/** The last frame of the unfolding. Entry labels follow on the next one. */
export const OPENED_AT = 47;
/** The frame every entry label is whole on. */
export const LABELS_AT = 52;
/** The frame the first receipt shows in the pocket's mouth on. */
export const RECEIPT_CUE = 60;
/** Frames from a receipt's first sight to its dock. */
export const TRAVEL_FRAMES = 20;
/** Frames a tab has to close in, once its receipt has docked. */
export const CLOSE_FRAMES = 6;
/** Frames a docked receipt has to open to its full size in. */
export const UNFOLD_FRAMES = 4;
/** Frames the words of a docked receipt have to come in. */
export const RECEIPT_WORDS_FRAMES = 4;
/** Frames after which a departed receipt has left the pocket for sure. */
const EXIT_FRAMES = 12;

/** Frames between departures that keep two receipts on the way apart. */
const STAGGER_FRAMES = 10;
/** The last frame a receipt may dock on. */
const LAST_DOCK = 120;

/**
 * When each receipt departs, in authored order, for the receipts, their tabs
 * and the pocket. The theme's stagger spreads them out, but never closer
 * than two can travel and never past the last dock.
 */
export function getDepartures({
  numReceipts,
  motion,
}: Readonly<{ numReceipts: number; motion: VideoMotion }>): number[] {
  const room = LAST_DOCK - TRAVEL_FRAMES - RECEIPT_CUE;
  const widest = Math.floor(room / Math.max(1, numReceipts - 1));
  // A tempo of 0 makes a stagger of none "not a number".
  const themed = motion.scaleStagger(STAGGER_FRAMES);
  const spread = Number.isNaN(themed) ? 0 : Math.round(themed);
  const stagger = Math.max(STAGGER_FRAMES, Math.min(widest, spread));
  return Array.from({ length: numReceipts }, (_, index) => {
    return RECEIPT_CUE + index * stagger;
  });
}

/**
 * The frame the pocket marks that everything in it has gone out on.
 * Undefined for a pocket nothing leaves.
 */
export function getEmptiedAt(
  departures: readonly number[],
): number | undefined {
  const last = departures.at(-1);
  return last === undefined ? undefined : last + EXIT_FRAMES;
}
