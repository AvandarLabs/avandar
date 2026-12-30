/** The round key of a row, wherever it is. */
export const KEY = {
  /** From its middle to its ring. */
  radius: 9,
  /** From the middle of one key to the next. */
  pitch: 22,
  /** The middle of the keys at the head of the rows. */
  x: 450,
  /** The left end of such a key, where a leader arrives. */
  left: 441,
  /** From the middle of a key down to the baseline of its number. */
  baseline: 4,
} as const;

/** The rows of the table. */
export const ROWS = {
  /** The middle of the first key. */
  y: 132,
  /** From one row to the next. */
  pitch: 69,
  /** Where the line over a row begins. */
  lineX: 475,
  /** Where rows end. */
  right: 920,
  /** Where the number of a row's point on the map begins. */
  referenceX: 472,
  /** Where a row's ID begins. */
  idX: 510,
  /** The room for one value. */
  columnWidth: 210,
  /** The baseline of the column names. */
  headsY: 116,
} as const;

/** Where the values of a coordinate stand. */
export const COLUMNS = [
  { field: "latitude", x: 480, limit: 90 },
  { field: "longitude", x: 710, limit: 180 },
] as const;

/** The map. Its edges are the limits of the two coordinates. */
export const MAP = {
  /** Longitude -180. */
  x: 50,
  /** Latitude 90. */
  y: 180,
  /** All longitudes. */
  width: 340,
  /** All latitudes. */
  height: 210,
} as const;

/** What the gutter between the map and the rows is for, by its lanes. */
export const GUTTER = {
  /** The upright parts of leaders. */
  leaders: [397, 403],
  /** Keys on their way. */
  keys: 418,
} as const;

/** The way for keys between the numbers under the map and the trays. */
export const CORRIDOR_Y = 419.5;

/** The trays, from left to right. */
export const TRAY = {
  /** The left end of the first one. */
  x: 40,
  /** The upper edge of them all. */
  y: 433,
  /** Of each tray. */
  width: 112,
  /** Of each tray, with room for two rows of keys. */
  height: 50,
  /** From one tray to the next. */
  pitch: 119,
  /** From the left end of a tray to the middle of its first key. */
  firstKey: 14,
  /** How many keys lie side by side. */
  keysInRow: 4,
  /** From the left end of a tray to the right end of its tally. */
  tally: 106,
  /** The room for the words under a tray. */
  wordsWidth: 106,
  /** The first baseline of the words under a tray. */
  wordsY: 500,
} as const;
