/** The frame of a map. Both maps have the same one, side by side. */
export const MAP_FRAME = {
  /** The left edge of the local map. */
  localX: 40,
  /** The left edge of the map on display. */
  displayX: 500,
  /** The top edge of both. */
  y: 152,
  /** Their width and their height. */
  size: 266,
  /** Around the plot, so that a sign at its edge stays inside. */
  padding: 13,
} as const;

/** The length of one unit, across and down, on both maps. */
export const MAP_UNIT = 2.4;

/** The signs on the maps and in the lists. */
export const SIGN = {
  /** The radius of a moved place. */
  radius: 6,
  /** The heaviest line that still leaves it open. */
  line: 2.2,
  /** From one ring to the next around the same place. */
  ringStep: 4,
  /** The radius of the dot of a true place. */
  source: 3.5,
  /** The widest seam around that dot. */
  sourceSeam: 1.2,
  /** What stays free around a sign. */
  gap: 3,
} as const;

/** The room of a location's number, which has one digit. */
export const NUMBER_BOX = {
  /** From its middle to its side. */
  halfWidth: 7,
  /** From its middle to its top. */
  halfHeight: 8,
} as const;

/** The lists under the maps, one row for every location. */
export const ROWS = {
  /** The baseline of the first row. */
  y: 474,
  /** From one row to the next. */
  pitch: 43,
  /** From the left edge of the map to the middle of the signs. */
  signX: 9,
  /** From the left edge of the map to the numbers. */
  numberX: 24,
  /** From the left edge of the map to the names. */
  nameX: 46,
  /** How wide a name may be. */
  nameWidth: 146,
  /** From the left edge of the map to the right half of a row. */
  detailX: 208,
  /** How wide the right half of a row may be. */
  detailWidth: 212,
} as const;
