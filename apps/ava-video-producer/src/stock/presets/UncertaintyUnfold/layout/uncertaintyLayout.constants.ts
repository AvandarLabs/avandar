/** The ruler that every value is placed on. */
export const RULER = {
  /** Where the smallest value stands. */
  left: 100,
  /** Where the largest value stands. */
  right: 860,
} as const;

/** How far the reference blade reaches to either side of the ruler. */
export const BLADE_REACH = 36;

/** Distance from the ruler to the texts above and below its marks. */
export const LABEL_REACH = BLADE_REACH + 6;

/** Space between a value and the names of the roles it has. */
export const ROLES_GAP = 3;

/** Space between two rows of values. */
export const ROW_GAP = 6;

/** Radius of the estimate marker. */
export const MARKER_RADIUS = 7;

/** Leftmost and rightmost ink of the picture. */
export const SIDES = {
  /** A little inside the canvas's left edge. */
  left: 4,
  /** A little inside its right edge. */
  right: 956,
} as const;

/** Fits the longest number, 25 characters, on two lines. */
export const NUMBER_WIDTH = 108;

/** Clears the estimate marker where it stands on an end of the ruler. */
export const AXIS_END_GAP = 14;

/** Fixed baselines of the two texts at the top of the picture. */
export const HEADER = {
  /** Baseline of the context label. */
  contextY: 56,
  /** Baseline of the estimate's name. */
  titleY: 128,
} as const;

/** Lowest ink of the picture. */
export const BOTTOM = 594;
