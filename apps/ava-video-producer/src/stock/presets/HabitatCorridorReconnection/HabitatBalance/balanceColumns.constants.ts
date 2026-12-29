/** The columns of the land balance: both parts of the region and its whole. */
export const BALANCE_COLUMNS = {
  /** The habitat, with every part of its sum. */
  habitat: { x: 32, width: 396 },
  /** All other land. */
  other: { x: 440, width: 300 },
  /** The whole region. */
  total: { x: 752, width: 176 },
} as const;
