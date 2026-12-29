/** The frames on which each step of the filter before the transfer happens. */
export const PUSHDOWN_CUES = {
  /** The scene is fully there, whatever tempo the theme has. */
  openEnd: 28,
  /** Rows, condition and tray appear. */
  scene: 13,
  /** All of them are fully there. */
  sceneEnd: 37,
  /** The condition sets out for the source. */
  travel: 38,
  /** It is docked over the values. */
  dock: 65,
  /** Its caption is fully there. */
  dockEnd: 72,
  /** The first row is judged. */
  judge: 66,
  /** The last row is judged. */
  judgeLast: 84,
  /** All verdicts stand, and the rows that stay are counted. */
  judged: 87,
  /** The first copy lands. */
  land: 106,
  /** The last one lands, if there are several. */
  landLast: 118,
  /** Everything stands. */
  end: 122,
} as const;

/** How many frames a copy is on its way. */
export const PUSHDOWN_FLIGHT = 18;
