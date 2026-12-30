/**
 * Canvas positions shared by the session's units, containers and labels, in
 * the 960 by 600 stock canvas. `getSessionLayoutFromInput` places the units
 * from these numbers and the drawing components paint the containers from the
 * same ones, so a wall and the unit beside it cannot drift apart.
 *
 * Horizontal space overhead, from y 43 to y 185, is the transport band. Only
 * units may be painted there.
 */
export const SESSION_GEOMETRY = {
  /** Painted size of one unit. It has no stroke. */
  unit: { width: 7, height: 9 },
  /** Free space kept between a resting unit and the wall beside it. */
  wallClearance: 2.5,
  /**
   * The farthest a hand-drawn wall may stray from its smooth line. Units and
   * labels stand a few pixels from both sides of most walls.
   */
  wallStray: 1.5,
  /** Shared height of the carrier, used panel and remaining tray openings. */
  openingY: 232,
  /** The supply carrier and the height its units wait at. */
  carrier: { left: 35, right: 245, bottom: 372, shelfY: 262 },
  /** The panel that holds every recipient's pocket. */
  usedPanel: { left: 280, right: 646, bottom: 530, terminalY: 294 },
  /** Space each recipient reserves in the row, and where units rest in it. */
  pocket: { firstX: 296, baseWidth: 24, widthPerUnit: 14, unitInset: 12 },
  /** The tray for units still in stock. */
  remainingTray: { left: 690, right: 804, firstX: 695, terminalY: 274 },
  /** The tray for lost units, which opens lower than the others. */
  lossTray: {
    left: 818,
    right: 942,
    firstX: 825,
    terminalY: 414,
    openingY: 384,
  },
} as const;

/** How every label of the session is set, whatever its width. */
export const SESSION_LABEL = {
  /** Font size of a label. */
  fontSize: 12,
  /** Lines a label may take where its place allows no more or fewer. */
  maxLines: 3,
  /** Splits a word that is wider than its label. */
  breakLongWords: true,
  /** Treats a run of spaces as one. */
  normalizeWhitespace: true,
} as const;
