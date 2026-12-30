/** The squares on the map. Three of them take up the whole width of 330. */
export const GRID = {
  /** The left edge of the first column. */
  x: 40,
  /** The top edge of the first row. */
  y: 150,
  /** The width and height of a square. */
  cell: 110,
} as const;

/** The two tables beside the map. */
export const TABLES = {
  /** The left edge of each. */
  x: [400, 680],
  /** The width of each. They stand 20 apart. */
  width: 260,
  /** From one row to the next, in step with the rows of squares. */
  row: 110,
} as const;
