/** The frames on which records are counted. No theme moves them. */
export const GRID_CUES = {
  /** Plot, axes, points and the waiting boxes appear. */
  plot: 12,
  /** All of them stand. */
  stand: 47,
  /** The first point leaves for its box. */
  leaving: 48,
  /** The last point has left. */
  lastLeaving: 76,
  /** The first point lands and is counted. */
  landing: 77,
} as const;
/** From one landing to the next. */
export const LANDING_STEP = 4;
