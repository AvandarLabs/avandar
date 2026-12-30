/** The plot with the grid and the points. */
export const PLOT = {
  /** Its left edge. */
  x: 180,
  /** Its top edge. */
  y: 200,
  /** Its width and its height. */
  size: 280,
  /** The length of one unit of the grid. */
  scale: 2.8,
} as const;

/** The scale of the field, from none to the highest value it can show. */
export const SCALE = {
  /** Its left edge. */
  x: 610,
  /** Its top edge. */
  y: 290,
  /** Its length. */
  width: 280,
  /** Its height. */
  height: 12,
} as const;

/** The column of words and figures. */
export const COLUMN = {
  /** Its left edge. */
  x: 610,
  /** Its width. */
  width: 310,
} as const;
