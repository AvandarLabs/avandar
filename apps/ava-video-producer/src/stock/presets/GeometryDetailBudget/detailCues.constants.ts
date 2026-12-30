/** The frames on which something new is seen or known. */
export const DETAIL_CUES = {
  /** The original line and its points set out. */
  original: 12,
  /** The original line stands with all its points. */
  originalWhole: 39,
  /** The first test begins. */
  firstTest: 40,
  /** The last verdict falls. */
  lastVerdict: 129,
  /** The original line begins to step back behind the simplified one. */
  result: 130,
  /** Nothing changes any more. */
  settled: 148,
} as const;

/** How far into a test, as a share of it, each of its parts is known. */
export const TEST_SHARES = {
  /** The point that lies farthest from the chord is ringed and measured. */
  farthest: 0.3,
  /** Its distance stands in the list. */
  distance: 0.55,
} as const;
