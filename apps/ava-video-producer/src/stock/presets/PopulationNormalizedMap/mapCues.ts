/** The frames on which the map says something new. */
export const MAP_CUES = {
  /** The people of each zone come in under its count. */
  people: 38,
  /** They are whole by this frame under every theme. */
  peopleLast: 62,
  /** Count color and count scale begin to leave. */
  countsLeave: 75,
  /** From here on there are only outlines. */
  countsGone: 84,
  /** Rate color, rates, scale and unit, all at once. */
  rates: 90,
  /** The outlines of the new picture are at full weight. */
  settled: 97,
  /** Without fractions, the count and its line are gone. */
  fractionsGone: 118,
} as const;
