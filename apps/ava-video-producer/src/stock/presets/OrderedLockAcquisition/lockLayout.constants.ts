/** The trays that the keys lie on, one above each column of tiles. */
export const LOCK_TRAY = {
  /** The upper edge of both. */
  top: 55,
  /** From the left edge of one to its right one. */
  width: 240,
  /** From the upper edge to the lower one. */
  height: 84,
} as const;

/** The tiles that the operations ask with, two in a strip. */
export const LOCK_TILE = {
  /** From the left edge of one to its right one. */
  width: 200,
  /** From the upper edge to the lower one. */
  height: 94,
} as const;

/** The columns of trays and tiles, and the rows of the operations. */
export const LOCK_GRID = {
  /** The left edge of the first column. */
  left: 340,
  /** From one column to the next. */
  column: 260,
  /** The upper edge of the first strip. */
  top: 180,
  /** From one strip to the next. */
  row: 200,
  /** The left edge of the names of the operations. */
  names: 50,
} as const;

/** A corner of a tray or a tile, before the theme's corner style. */
export const LOCK_CORNER = 6;
/** The heaviest edge that lets one tile pass between the strips. */
export const HEAVIEST_EDGE = 2.5;
