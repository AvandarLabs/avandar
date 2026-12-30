/** The frames on which the parts of the graphic change. */
export const DISPLACEMENT_CUES = {
  /** The true places and both maps appear. */
  places: 12,
  /** All of them stand. */
  placesWhole: 35,
  /** The first location is moved on the local map. */
  moves: 36,
  /** The last location is moved, and its new place stands. */
  movesWhole: 78,
  /** The first moved place appears on display. */
  given: 79,
  /** The last of three stands on display. */
  givenWhole: 109,
  /** From one location to the next on display. */
  givenStep: 10,
} as const;

/** The share of a location's time in which its line is drawn. */
export const LINE_SHARE = 0.6;
