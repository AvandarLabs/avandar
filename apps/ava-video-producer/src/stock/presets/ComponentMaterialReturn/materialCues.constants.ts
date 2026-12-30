/**
 * The frames on which something changes. They are the same in every theme: a
 * theme's tempo changes how long things take, never when they arrive.
 */
export const MATERIAL_CUES = {
  /** The lid of the returned device rises. */
  openLid: 14,
  /** The lid is gone, or earlier where the theme's departures are short. */
  lidIsGone: 24,
  /** The operator reaches for the first part. */
  approach: 25,
  /** The first part is gripped. */
  route: 31,
  /** All parts are in place and the operator stands still. */
  close: 109,
  /** The shell and the equation are complete. */
  settled: 115,
} as const;
