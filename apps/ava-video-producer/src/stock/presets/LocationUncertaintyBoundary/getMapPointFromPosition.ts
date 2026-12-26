/** The square map. A unit of the data is as long across as it is down. */
export const MAP = {
  /** Its left edge. */
  x: 50,
  /** Its top edge. */
  y: 140,
  /** How wide and how high it is. */
  size: 360,
  /** The length of one unit of the data. */
  unit: 3.6,
} as const;

/** The list of districts, one row each. */
export const DISTRICT_ROWS = {
  /** The left edge of the list. */
  x: 480,
  /** The top edge of the first row. */
  y: 116,
  /** From one row to the next. */
  pitch: 40,
} as const;

/** The list of records, one row each. */
export const RECORD_ROWS = {
  /** The left edge of the list. */
  x: 472,
  /** The top edge of the first row. */
  y: 315,
  /** From one row to the next. */
  pitch: 31,
} as const;

/** The cells at the end of a row, where its answer will stand. */
export const ANSWER_CELL = {
  /** The left edge of every cell. */
  x: 866,
  /** The width of a cell. */
  width: 36,
  /** The height of a cell. */
  height: 23,
} as const;

/** Where a position in the data lies on the stage. */
export function getMapPointFromPosition([x, y]: readonly [
  number,
  number,
]): readonly [number, number] {
  return [MAP.x + x * MAP.unit, MAP.y + y * MAP.unit];
}
