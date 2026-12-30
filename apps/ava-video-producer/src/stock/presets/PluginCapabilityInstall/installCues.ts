/** The frames of the clip that everything in it is timed by. */
export const INSTALL_CUES = {
  /** The tool starts to appear outside its place. */
  toolAppears: 12,
  /** The tool is there at the latest, still outside. */
  toolThere: 38,
  /** The choice is told, and a chosen tool sets out. */
  decided: 39,
  /** The choice can be read, whatever the motion of the theme is. */
  told: 47,
  /** The tool sits in its place, or is known to stay outside. */
  seated: 67,
  /** The result opens with an empty track and 0 for every category. */
  resultOpens: 68,
  /** The first row is read and counted. */
  firstRow: 73,
  /** From one row to the next. */
  rowFrames: 7,
  /** The last mark is gone and the result rests. */
  rests: 125,
} as const;
