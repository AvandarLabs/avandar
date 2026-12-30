/** The frames on which each step of the installation happens. */
export const SHADE_CUES = {
  /** Sites with an installation light up and name it, with its stage. */
  sites: 30,
  /** The sites are lit. */
  lit: 36,
  /** The first strip of new shade starts to grow. */
  growth: 48,
  /** The last strip has its full width. */
  grown: 94,
  /** Every site shows its amounts, and its light goes out. */
  amounts: 95,
  /** The sites are added up. */
  total: 105,
  /** Nothing moves from here on. */
  settled: 115,
} as const;
