/** The map: a hundred units of the input across and down, at one scale. */
export const MAP = {
  /** The left edge of the first unit. */
  x: 56,
  /** The top edge of the first unit. */
  y: 140,
  /** The length of a unit in both directions. */
  unit: 3.4,
  /** The card it lies on. */
  card: { x: 40, y: 124, width: 372, height: 372 },
} as const;

/** The number of a plot, on the map and in the table. */
export const BADGE = {
  /** The radius of its circle. */
  radius: 9,
  /** From its middle to the edge of the card, at the least. */
  cardRoom: 11,
  /** From its middle to the plot it stands beside. */
  room: 14,
} as const;

/** The table beside the map, one row for each plot. */
export const TABLE = {
  /** The middle of the numbers. */
  numbersX: 452,
  /** The left edge of names and first sizes. */
  plotX: 470,
  /** The left edge of what is left. */
  restX: 700,
  /** How wide each of the two columns is. */
  columnWidth: 220,
  /** From the left edge of the names to the right edge of the table. */
  width: 450,
  /** The baseline of the heads. */
  headsY: 136,
  /** The baseline of the first name. */
  y: 208,
  /** From one row to the next. */
  pitch: 100,
  /** The baseline of the building's name. */
  buildingY: 528,
} as const;
