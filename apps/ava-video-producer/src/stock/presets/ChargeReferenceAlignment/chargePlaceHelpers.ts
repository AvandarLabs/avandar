/** Where the names of the compared fields stand. */
export const KEY_COLUMN = {
  /** Where they start. */
  x: 30,
  /** The room for each of them. */
  width: 200,
};

/** The rows of the comparison, the same for both sources. */
export const CELLS = {
  /** The top of the first row. */
  y: 122,
  /** From one row to the next. */
  pitch: 38,
  /** How wide a value's cell is. */
  width: 326,
  /** How high a value's cell is. */
  height: 31,
  /** Where the billed values start. */
  billedX: 238,
  /** Where the reference starts, and where a differing value stays. */
  outX: 600,
  /** Where an equal value ends up, right beside the billed one. */
  metX: 570,
};

/** The mark in the gap of a row that differs. */
export const NOTCH = {
  /** Its open side. */
  x: 575,
  /** How far it reaches into the gap. */
  width: 14,
  /** How high it is. */
  height: 13,
};

/** Two bars from one zero, each under its own words. */
export const LANES = {
  /** Where both bars start. */
  zeroX: 290,
  /** The length of the larger amount. */
  width: 600,
  /** The top of the first bar. */
  y: 400,
  /** From one bar to the next. */
  pitch: 48,
  /** How thick a bar is, by what the graphic is about. */
  heights: { keys: 12, amounts: 16 },
  /** Where the amount over a bar starts. */
  amountX: 298,
  /** Where the name beside the amount starts. */
  nameX: 420,
};

/** The bracket under the bars. */
export const BRACKET = {
  /** How low it runs. */
  y: 478,
  /** What its arms leave free under a bar. */
  clearance: 3,
  /** The usual baseline of the words under it. */
  wordsY: 498,
};

/** Where the words of the stage end on the right. */
export const RIGHT_EDGE = 936;

/** The top of a row of the comparison. */
export function getRowTop(index: number): number {
  return CELLS.y + index * CELLS.pitch;
}

/** The top of a bar. */
export function getLaneTop(index: number): number {
  return LANES.y + index * LANES.pitch;
}

/** The length of a bar on the scale both amounts share. */
export function getBarWidth({
  total,
  domain,
}: Readonly<{ total: number; domain: number }>): number {
  return (total / domain) * LANES.width;
}
