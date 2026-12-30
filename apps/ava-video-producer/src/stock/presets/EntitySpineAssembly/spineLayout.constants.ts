/** The records, one under the other. */
export const SPINE_RECORDS = {
  /** The left edge of all records. */
  left: 50,
  /** The upper edge of the first one. */
  top: 104,
  /** From the left edge to the right one. */
  width: 230,
  /** From the upper edge of one record to its lower one. */
  height: 54,
  /** From the upper edge of one record to the next. */
  pitch: 60,
} as const;

/** The rows, one for each place. */
export const SPINE_ROWS = {
  /** The left edge of all rows. */
  left: 460,
  /** The upper edge of the first one. */
  top: 120,
  /** From the left edge to the right one. */
  width: 440,
  /** From the upper edge of one row to its lower one. */
  height: 84,
  /** From the upper edge of one row to the next. */
  pitch: 100,
  /** The left edge of the values. */
  valueX: 690,
  /** The widest line of a value. */
  valueWidth: 195,
  /** From the upper edge of a row to the middle of its sum. */
  track: 53,
} as const;

/** The numbers between the records and the rows. */
export const SPINE_CHIPS = {
  /** The left edge of a copy beside its record, clear of all records. */
  left: 286,
  /** The right edge of the chips that stand at a row, clear of its edge. */
  right: 450,
  /** From the left edge of a chip to its number. */
  inset: 6,
  /** The widest number as it is painted, clear of the rows. */
  room: 160,
  /** The height of a copy. */
  copyHeight: 18,
  /** The height of a sum. */
  sumHeight: 23,
  /** From the upper edge of a row to the middle of its copies. */
  middle: 44,
  /** From one copy of a row to the next. */
  pitch: 26,
  /** From one copy of a row to the next once they have closed up. */
  closePitch: 22.5,
  /** From the upper edge of a row to the value that is counted right now. */
  operand: 19,
} as const;

/** The words of a row, measured from its upper left corner. */
export const SPINE_ROW_WORDS = {
  /** From the left edge to the name and the ID. */
  inset: 15,
  /** The first baseline of the name. */
  y: 18,
  /** The lower end of the name's room, above the way of the sum. */
  bottom: 40,
  /** The widest name, right over the value. */
  width: 410,
  /** The widest ID, and the widest name in larger type, beside the value. */
  besideValue: 200,
  /** The most lines of the name. */
  maxLines: 2,
  /** The baseline of the ID. */
  idY: 77,
} as const;
