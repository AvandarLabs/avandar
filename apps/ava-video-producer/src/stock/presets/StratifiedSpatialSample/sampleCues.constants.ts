/** When each part of the story starts, in frames of the clip. */
export const SAMPLE_CUES = {
  /** The map is divided, and each part says how many sites it has. */
  parts: 12,
  /** The borders stand. */
  partsDrawn: 36,
  /** The slot of the first part. The others follow one by one. */
  picks: 40,
  /** How long each part has. */
  slot: 16,
  /** From the rings on the map to those in the list. */
  rows: 6,
  /** From the start of a slot to the fraction of its part. */
  fraction: 15,
  /** All three totals. */
  totals: 104,
} as const;
