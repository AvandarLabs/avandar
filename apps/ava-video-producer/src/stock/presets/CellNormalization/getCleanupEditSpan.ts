/** The frame that reserved comparison slots begin revealing their originals. */
export const RAIL_CUE = 44;
/** Both original and result headings are legible by their discrete handoff. */
export const TITLE_CUE = 60;
/** Status notes are complete once every changed row has switched. */
export const EXPLANATION_CUE = 107;

/** CellNormalization puts the rail on the same vertical grid as CleanupRow. */
export const CLEANUP_ROW_GRID = {
  /** The first row's top in stage units. */
  top: 142,
  /** Distance between successive row tops. */
  pitch: 88,
  /** Height of one row enclosure. */
  height: 82,
} as const;

/** CleanupRow cues an authored change within its share of the edit window. */
export function getCleanupEditSpan(
  index: number,
  total: number,
): { from: number; to: number } {
  const from = 61 + Math.floor((index * 46) / total);
  const to = 61 + Math.floor(((index + 1) * 46) / total) - 1;
  return { from, to };
}
