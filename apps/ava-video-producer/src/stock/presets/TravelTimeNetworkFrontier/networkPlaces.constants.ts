/** Where the network is drawn. */
export const PLOT = {
  /** Its left edge. */
  x: 48,
  /** Its top edge. */
  y: 150,
  /** The length of a unit across. */
  across: 4,
  /** The length of a unit down. */
  down: 3.4,
} as const;

/** The part of the stage that costs and numbers may stand in. */
export const LABEL_AREA = {
  /** Its left edge. */
  left: 34,
  /** Its top edge. */
  top: 136,
  /** Its right edge. */
  right: 500,
  /** Its bottom edge. */
  bottom: 540,
} as const;

/** The sign of a stop. */
export const STOP = {
  /** Its radius. */
  radius: 7,
  /** From one ring to the next around the same place. */
  ringStep: 4,
  /** The heaviest line that still leaves it open. */
  line: 2.2,
  /** What stays free around the sign. */
  gap: 3,
} as const;

/** The room of a stop's number, which has one digit. */
export const NUMBER_BOX = {
  /** From its middle to its side. */
  halfWidth: 7,
  /** From its middle to its top. */
  halfHeight: 8,
} as const;

/** The frame around a cost or a key beside its road. */
export const CHIP = {
  /** From its middle to its top. */
  halfHeight: 9,
  /** From its middle to its side, by how many digits it holds. */
  halfWidths: [9, 14],
  /** The heaviest line that still leaves its text free. */
  line: 1.2,
  /** The radius of its corners in a theme with round ones. */
  corner: 4,
} as const;

/** How far a tick at the end of a stretch reaches from the road. */
export const TICK_REACH = 8;

/** The list of stops, one row each. */
export const STOP_ROWS = {
  /** The middle of the signs. */
  markX: 549,
  /** The left edge of the numbers. */
  numberX: 566,
  /** The left edge of the names. */
  nameX: 592,
  /** How wide a name may be. */
  nameWidth: 190,
  /** The right edge of the times. */
  timeRight: 912,
  /** How wide a time may be. */
  timeWidth: 112,
  /** The baseline of the first row. */
  y: 156,
  /** From one row to the next. */
  pitch: 54,
} as const;

/** The list of roads that only have a key beside them. */
export const KEY_ROWS = {
  /** The left edge of the first column. */
  x: 540,
  /** The middle of the first row. */
  y: 492,
  /** From one column to the next. */
  column: 190,
  /** From one row to the next. */
  pitch: 27,
  /** How many rows a column has. */
  numRows: 4,
} as const;
