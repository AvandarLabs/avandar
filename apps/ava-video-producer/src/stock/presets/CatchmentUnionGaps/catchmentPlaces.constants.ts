/** The map: a hundred units of the data across and down. */
export const MAP = {
  /** The left edge of the data. */
  x: 70,
  /** The top edge of the data. */
  y: 160,
  /** The length of a unit across. */
  unitX: 4.8,
  /** The length of a unit down. */
  unitY: 2.8,
  /** The card it lies on. */
  card: { x: 60, y: 150, width: 500, height: 300 },
} as const;

/** The number of a home, on the map and in the list. */
export const BADGE = {
  /** The radius of its outline. */
  radius: 11,
  /** The room it takes on the map with everything drawn around it. */
  room: 17,
  /** The radii of the rings that areas answer with. */
  answers: [13.75, 16.75],
  /** The radius of the dot on the home itself. */
  dot: 3,
  /** What is kept free around that dot, so that no ring reaches it. */
  dotRoom: 6,
} as const;

/** The list of homes, one row each. */
export const HOME_ROWS = {
  /** The middle of the numbers. */
  x: 638,
  /** The left edge of the names. */
  namesX: 660,
  /** The middle of the first row. */
  y: 154,
  /** From one row to the next. */
  pitch: 26,
} as const;
