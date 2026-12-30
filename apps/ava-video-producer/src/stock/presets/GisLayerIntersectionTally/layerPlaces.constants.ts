/** The map: a hundred units of the data across and down. */
export const MAP = {
  /** Its left edge. */
  x: 110,
  /** Its top edge. */
  y: 180,
  /** The length of a unit across. */
  unitX: 3.8,
  /** The length of a unit down. */
  unitY: 2.7,
} as const;

/** Where numbers may stand beside the homes, some of it outside the map. */
export const BADGE_AREA = {
  /** Its left edge. */
  x: 60,
  /** Its top edge. */
  y: 146,
  /** How far it reaches across. */
  width: 490,
  /** How far it reaches down. */
  height: 344,
} as const;

/** The number of a home, on the map and in the list. */
export const BADGE = {
  /** The radius of its outline. */
  radius: 11,
  /** The room it takes with a ring around it. */
  room: 14,
  /** The radius of the dot on the home itself. */
  dot: 3,
  /** The radius that is kept free of hatch around that dot. */
  clearing: 6,
} as const;

/** The list of homes, one row each. */
export const HOME_ROWS = {
  /** The middle of the numbers. */
  x: 592,
  /** The left edge of the names. */
  namesX: 612,
  /** The middle of the first row. */
  y: 174,
  /** From one row to the next. */
  pitch: 28,
  /** The right edge of the amounts. */
  right: 926,
} as const;
