/** The frames on which the borders or the tables change. */
export const GROUPING_CUES = {
  /** The first borders begin to fade and their table steps back. */
  firstLeaves: 43,
  /** From here on nothing is left of the first borders. */
  firstGone: 66,
  /** The next borders set out, under the title of their own table. */
  nextBorders: 67,
  /** The next borders are closed. */
  nextDrawn: 88,
  /** The numbers of the next table, read from the closed borders. */
  nextValues: 89,
  /** The borders have answered the numbers, and everything rests. */
  settled: 99,
} as const;
