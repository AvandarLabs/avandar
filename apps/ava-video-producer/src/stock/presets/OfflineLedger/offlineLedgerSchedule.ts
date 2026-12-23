/**
 * The one cue schedule every ledger part reads: rows, impressions, the
 * connection glyph and the captions. Slots are a fixed 16 frames wide and
 * themed transitions are clamped inside them, so no tempo or stagger token
 * can move a confirmation or an impression off its frame.
 */

/** The cue the connection arc starts to collapse on. */
export const COLLAPSE_CUE = 30;
/** The cue the connection reads unavailable on, at every tempo. */
export const OFFLINE_CUE = 36;
/** The cue the first entry starts being written on. */
export const FIRST_WRITE_CUE = 44;
/** Frames between entries, the fixed writing cadence. */
export const CADENCE_FRAMES = 16;
/** Frames one row's ink takes to appear, inside its slot. */
export const WRITE_FRAMES = 6;
/** Frames after a write starts at which its row mark confirms. */
export const CONFIRM_OFFSET = 10;
/** Frames after a write starts at which its impression has settled. */
export const IMPRESSION_OFFSET = 11;
/** The cue the retained caption may first appear on. */
export const RETAINED_CUE = 108;
/** The first frame of the stored group's brief emphasis. */
export const EMPHASIS_FROM = 112;
/** The frame the stored group's emphasis has ended by. */
export const EMPHASIS_TO = 120;

/** One entry's write, confirmation and impression cues. */
export function getEntrySchedule(index: number): Readonly<{
  writeAt: number;
  confirmAt: number;
  impressionAt: number;
}> {
  const writeAt = FIRST_WRITE_CUE + index * CADENCE_FRAMES;
  return {
    writeAt,
    confirmAt: writeAt + CONFIRM_OFFSET,
    impressionAt: writeAt + IMPRESSION_OFFSET,
  };
}

/** The cue the first saved impression makes the storage caption eligible. */
export const FIRST_COMMIT_CUE = getEntrySchedule(0).impressionAt;

/** The stored group's emphasis envelope: up and back down inside its window. */
export function getEmphasisOpacity(frame: number): number {
  if (frame < EMPHASIS_FROM || frame >= EMPHASIS_TO) {
    return 0;
  }
  const phase = (frame - EMPHASIS_FROM + 1) / (EMPHASIS_TO - EMPHASIS_FROM + 1);
  return phase < 0.5 ? phase * 2 : (1 - phase) * 2;
}
