type Column = {
  /** Its left edge. */
  left: number;
  width: number;
};

/** From one case to the next, and how tall each of them is. */
export const REFRESH_ROW = {
  /** The top edge of the first one. */
  top: 112,
  /** From the top of one to the top of the next. */
  pitch: 106,
  /** From its top to its bottom edge. */
  height: 98,
};

/** Where the source puts its rows, apart from the cases. */
export const REFRESH_RAIL: Column = {
  /** Its left edge. */
  left: 50,
  /** From its left to its right edge. */
  width: 166,
};

/** The cases themselves, the source's words on the left of them. */
export const REFRESH_CASE: Column = {
  /** Its left edge. */
  left: 240,
  /** From its left to its right edge. */
  width: 670,
};

/** Between the edge of a card and its words. */
export const REFRESH_INSET = 14;
