/** The frames on which each step starts and stands. */
export const SPINE_CUES = {
  /** A copy of each value comes out beside its record. */
  copy: { cue: 33, last: 38 },
  /** The copies go to the row they belong to. */
  bring: { cue: 39, last: 62 },
  /** The copies of a row close up. */
  gather: { cue: 76, last: 95 },
  /** Each row shows one sum in place of its copies. */
  sum: 96,
  /** The sums go along their row to its value. */
  attach: { cue: 113, last: 134 },
  /** The word for a row without any record. */
  missing: 135,
  /** The words about the result. */
  after: 140,
} as const;

/** How a row with many records counts them, one after the other. */
export const SPINE_COUNT = {
  /** From this many records on, there is no room for all copies at once. */
  fewest: 4,
  /** The frame on which the first record counts. */
  first: 38,
  /** From one record to the next. */
  step: 10,
} as const;

/** How long a record stays lit from the frame on which its value counts. */
export const LIT_FRAMES = 10;
