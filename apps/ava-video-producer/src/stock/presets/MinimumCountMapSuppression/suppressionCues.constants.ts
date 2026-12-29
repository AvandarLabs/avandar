/** The frames on which the rule is applied. No theme moves them. */
export const SUPPRESSION_CUES = {
  /** Local cells, the rule and the key of the signs appear. */
  local: 12,
  /** All of them stand. */
  localStands: 43,
  /** The first gate moves. */
  gates: 44,
  /** The last gate is shut or open. */
  gatesSet: 70,
  /** The public cells appear, and released counts leave their gates. */
  release: 71,
  /** The frame and the name of every public cell stand. */
  cellsStand: 84,
  /** The first released count lands. */
  landing: 90,
} as const;
/** From one landing to the next. */
export const LANDING_STEP = 4;
