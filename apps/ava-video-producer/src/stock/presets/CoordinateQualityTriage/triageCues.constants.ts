/** When each row is looked at, sent off and counted, in frames of the clip. */
export const TRIAGE_CUES = {
  /** The value that decides about the first row lights up. */
  lights: 46,
  /** The first key leaves its row. Its value is lit in full by then. */
  leaves: 51,
  /** The first key is in its place, and its tally goes up. */
  lands: 78,
  /** From one row to the next. A leader stands before the next landing. */
  step: 8,
} as const;
