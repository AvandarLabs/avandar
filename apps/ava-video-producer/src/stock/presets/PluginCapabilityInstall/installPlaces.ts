/** The strip of source rows. */
export const ROWS = {
  /** The left edge of every row. */
  x: 45,
  /** The top of the first row. */
  y: 153,
  /** The width of a row, with the cell of its category. */
  width: 420,
  /** The height of a row. */
  height: 47,
  /** From the top of one row to the top of the next. */
  pitch: 48,
} as const;

/** The column of the rows that the tool reads. */
export const CATEGORY_COLUMN = {
  /** Its left edge. It ends with the row. */
  x: 246,
  /** Where its heading and its values are centered. */
  middle: 355.5,
  /** The longest line of a value. */
  textWidth: 205,
  /** The longest line of its heading, which may be wider than the column. */
  headingWidth: 276,
} as const;

/** The column on the right: the choice, the tool, its place and the result. */
export const TOOL_COLUMN = {
  /** Its left edge. */
  x: 500,
  /** Its width. */
  width: 395,
} as const;

/** The tool, from outside its place to inside it. */
export const TOOL = {
  /** Its left edge. */
  x: 506,
  /** Its width. */
  width: 383,
  /** Its height. */
  height: 92,
  /** Its top while it waits outside. */
  outsideY: 114,
  /** Its top once it sits in its place. */
  seatedY: 218,
} as const;

/** The place the tool fits into, as wide as the column. */
export const SOCKET = {
  /** Its top. */
  y: 212,
  /** Its height. */
  height: 104,
} as const;

/** One track for each category, as long as eight rows. */
export const TALLIES = {
  /** The top of the first category. */
  y: 416,
  /** From the top of one category to the top of the next. */
  pitch: 42,
  /** The height of a category. */
  height: 38,
  /** The longest line of a category's name. */
  nameWidth: 225,
  /** Where every track starts. */
  trackX: 738,
  /** The height of a track. */
  trackHeight: 22,
  /** The length one row adds. */
  unit: 16.875,
  /** The free part of that length between two segments. */
  gap: 6,
  /** The most rows an input can have. */
  mostRecords: 8,
  /** Where every number starts. */
  countX: 887,
  /** The room for a number. */
  countWidth: 45,
} as const;
