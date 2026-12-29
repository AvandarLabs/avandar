/** The line over everything. */
export const CONTEXT_COLUMN = {
  /** Where its lines start. */
  x: 60,
  /** The longest a line gets. */
  width: 840,
  /** Where its room starts. */
  top: 18,
  /** Where its room ends. */
  bottom: 54,
} as const;

/** The plan. */
export const FLOOR = {
  /** The left edge of the first column of tiles. */
  x: 60,
  /** The upper edge of the first row of tiles. */
  y: 145,
  /** How wide a tile is. */
  tileWidth: 82,
  /** How high a tile is. */
  tileHeight: 62,
} as const;

/** The column of the plan and its ruler. */
export const PLAN_COLUMN = {
  /** Where figures and the ruler start. */
  x: 60,
  /** Where words have to end. */
  right: 440,
  /** From a figure to its words. */
  gap: 12,
  /** The widest a figure gets. */
  figureWidth: 92,
  /** The room of the gross area, over the plan. */
  gross: { top: 60, bottom: 137 },
  /** The room of the usable area: over the ruler, which it can push down. */
  usable: { top: 340, bottom: 466 },
  /** Where the words under the ruler have to end. */
  bottom: 592,
} as const;

/** The ruler. A floor that is slept on everywhere makes it full. */
export const RULER = {
  /** Where it starts. */
  x: 60,
  /** How long the gross area is on it. */
  fullWidth: 360,
  /** How high it is, however long. */
  height: 34,
  /** Where it stands under words that are not long. */
  top: 430,
  /** From the words to it, and from it to the words of the rest. */
  gap: 8,
} as const;

/** The table of the roles and the accounts. */
export const TABLE = {
  /** The areas of the roles end here, before their keys. */
  areaRight: 546,
  /** The widest the area of a role gets. */
  areaWidth: 64,
  /** The small tile of each role, with room for numbers up to this size. */
  key: { x: 556, width: 24, height: 22, largestNumber: 19 },
  /** The figures of the accounts end with the keys, right before the words. */
  figureRight: 580,
  /** The widest a figure of an account gets. */
  figureWidth: 84,
  /** All words of the table. */
  words: { x: 592, width: 328 },
  /** The first row of the roles, and how high each of them is. */
  roles: { top: 58, height: 48 },
  /** The rows of the accounts together. */
  accounts: { top: 262, bottom: 584 },
  /** The boxes of the two last results, and what is free between them. */
  box: { x: 490, right: 930, gap: 3 },
  /** Words keep this far from the edge of their row, or from its line. */
  margin: 2,
} as const;
