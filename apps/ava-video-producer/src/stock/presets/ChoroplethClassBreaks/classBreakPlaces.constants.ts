/** The type size of short labels, and the one of headings. */
export const CLASS_BREAK_USUAL_SIZE = {
  /** Words in zones, cards and keys. */
  label: 12,
  /** Headings, and the names of the schemes. */
  heading: 14,
} as const;

/** Three columns of zones, with the rows of the ruler's key under them. */
export const ZONE_GRID = {
  /** The left edge of the first column. */
  left: 48,
  /** The upper edge of the first row. */
  top: 118,
  /** From one column to the next. */
  columnPitch: 152,
  /** From one row to the next. */
  rowPitch: 142,
  /** The number of columns. */
  numColumns: 3,
  /** The width of a zone. */
  width: 136,
  /** The height of a zone. */
  height: 132,
} as const;

/** The scale of the values, under the zones. */
export const RULER = {
  /** Where the scale starts. */
  left: 64,
  /** The length of the scale. */
  width: 424,
  /** The middle of the scale. */
  y: 438,
  /** The height of its band. */
  height: 10,
  /** How far the mark reaches over the middle and under it. */
  reach: 14,
  /** The radius of a point. */
  pointRadius: 4,
  /** From one point to the next with the same value. */
  pointPitch: 9,
} as const;

/** The two schemes, and the mark beside the current one. */
export const SCHEME_CARDS = {
  /** The left edge of both cards. */
  left: 542,
  /** The upper edge of the first card. */
  top: 118,
  /** From one card to the next. */
  pitch: 228,
  /** The width of a card. */
  width: 370,
  /** The height of a card. */
  height: 216,
  /** The left edge of the current mark, beside the cards. */
  markLeft: 527,
  /** The width of the current mark. */
  markWidth: 5,
} as const;
