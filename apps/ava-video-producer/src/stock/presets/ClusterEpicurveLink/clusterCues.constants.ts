/** The frames on which things appear. No theme moves them. */
export const CLUSTER_CUES = {
  /** The bracket around the investigated cases comes in. */
  bracket: 24,
  /** The bracket stands. */
  stand: 38,
  /** The first case is found on the map and in the chart. */
  firstLink: 40,
  /** The chosen day is outlined, and its cases are ringed on the map. */
  day: 100,
  /** Both totals are told. */
  totals: 120,
} as const;
/** The most cases that are found one at a time. More are found in pairs. */
export const MOST_SINGLE_LINKS = 4;
/** From one step to the next, while three steps or fewer are needed. */
export const LONG_STEP = 20;
/** From one step to the next, when a fourth one has to fit. */
export const SHORT_STEP = 15;
