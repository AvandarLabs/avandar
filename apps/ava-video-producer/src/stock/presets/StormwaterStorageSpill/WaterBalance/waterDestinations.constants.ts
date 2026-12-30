/**
 * The four things that become of the storm water. The number and the slot of
 * the theme's categorical palette are the same on the scene, in the rail and
 * in the equation, so that a viewer can follow one amount through all three.
 */
export const WATER_DESTINATIONS = {
  /** Went into the ground. */
  infiltration: { number: 1, category: 2 },
  /** Left through the controlled outlet. */
  discharge: { number: 2, category: 1 },
  /** Is still in the basin at the end. */
  detained: { number: 3, category: 5 },
  /** Went over the crest. */
  overflow: { number: 4, category: 3 },
} as const;

/** What became of a part of the storm water. */
export type WaterDestination = keyof typeof WATER_DESTINATIONS;
