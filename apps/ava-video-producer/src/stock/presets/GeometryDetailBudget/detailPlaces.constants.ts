/** Where the line is drawn: a hundred units of the data each way. */
export const PLOT = {
  /** Its left edge. */
  x: 60,
  /** Its top edge. */
  y: 160,
  /** The length of a unit, across and down. */
  unit: 3.6,
} as const;

/** The mark on a point of the line. */
export const VERTEX = {
  /** The radius of the mark itself. */
  radius: 5,
  /** The radius of the ring around the point that is measured. */
  ring: 9,
  /** The heaviest line that still leaves the mark open. */
  line: 2.2,
} as const;

/** The room of a point's number, which has one digit. */
export const NUMBER_BOX = {
  /** From its middle to its side. */
  halfWidth: 7,
  /** From its middle to its top. */
  halfHeight: 8,
} as const;

/** The part of the stage that numbers may stand in. */
export const NUMBER_AREA = {
  /** Its left edge. */
  left: 40,
  /** Its top edge. */
  top: 170,
  /** Its right edge. */
  right: 460,
  /** Its bottom edge. */
  bottom: 590,
} as const;

/** The list of tests, one row each. */
export const TEST_ROWS = {
  /** The left edge of the chords. */
  chordX: 480,
  /** The middle of the marks of the tested points. */
  markX: 592,
  /** The left edge of the numbers of the tested points. */
  numberX: 604,
  /** The right edge of the distances. */
  distanceRight: 744,
  /** The left edge of the verdicts. */
  verdictX: 760,
  /** The right edge of the list. */
  right: 920,
  /** The baseline of the first row. */
  y: 410,
  /** From one row to the next. */
  pitch: 33,
} as const;
