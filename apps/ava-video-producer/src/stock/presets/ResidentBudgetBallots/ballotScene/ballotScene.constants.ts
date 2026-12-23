/** Fixed places and sizes of the ballot scene, in canvas units. */

/** A folded paper, the way it is carried, cast and brought out again. */
export const FOLDED_PAPER = {
  /** Side to side. */
  width: 28,
  /** Top to bottom. */
  height: 40,
} as const;

/** The residents and their screens, right of the project choices. */
export const RESIDENT_ROW = {
  /** Top edge of every paper in the row. */
  top: 44,
  /** Left edge of the first paper. */
  firstX: 480,
  /** Left edge of the last paper of a full row. */
  lastX: 875,
  /** The widest step from one resident to the next. */
  pitch: 92,
  /** From a paper's top left corner to its resident, who stands beside it. */
  personOffset: { x: -10, y: 18 },
  /** Height of a resident. */
  personSize: 28,
  /** The privacy screen, from the top left corner of the paper behind it. */
  screen: { x: -3, y: -3, width: 34, height: 46 },
} as const;

/** The ballot box. Its label is printed on the front, below the opening. */
export const BALLOT_BOX = {
  /** Left edge. */
  x: 340,
  /** Room for the label, and for eight papers side by side. */
  width: 276,
  /** Height of the opening. */
  top: 246,
  /** Height of the front. */
  height: 76,
  /** The closed lid's front edge. */
  closedLid: 12,
  /** How tall the lid stands when open. */
  openLid: 48,
  /** The slot in the lid. */
  slotWidth: 80,
} as const;

/** The screen that abstaining papers go behind, above their own lane. */
export const SIDE_SCREEN = {
  /** Left edge. */
  x: 636,
  /** Room for eight papers side by side, like the box. */
  width: 276,
  /** Upper edge, level with the opening of the box. */
  top: 246,
  /** Top to bottom. */
  height: 76,
} as const;

/** The height a paper drops out of sight at. */
export const MOUTH_TOP = {
  /** The slot, along the middle of the closed lid. */
  box: BALLOT_BOX.top - BALLOT_BOX.closedLid / 2,
  /** Upper edge of the side screen. */
  sideScreen: SIDE_SCREEN.top,
} as const;

/** Where a hand holds a folded paper, from the paper's top left corner. */
export const PAPER_GRIP = {
  /** To the right. */
  x: 14,
  /** Down. */
  y: 16,
} as const;

/** Top edge of the papers that wait above the box and the side screen. */
export const WAITING_TOP = 194;
/** The widest step from one waiting paper to the next. */
export const WAITING_PITCH = 38;

/** The columns papers are counted in. They fill from the bottom up. */
export const TALLY_LANES = {
  /** Left edge of the first lane. */
  left: 48,
  /** All lanes together, with a gutter after each. */
  width: 864,
  /** Lower edge of the lowest paper. */
  bottom: 458,
  /** Room for the papers of the fullest lane. */
  height: 255,
  /** The gap to the next lane. */
  gutter: 16,
} as const;

/** Heights and gaps of the papers in a lane. */
export const TALLY_PAPER = {
  /** Holds an ID on two lines. */
  minHeight: 31,
  /** Holds an ID on three lines. */
  maxHeight: 54,
  /** Bare canvas between two papers while the lane has room. */
  gap: 8,
  /** Papers side by side when a lane is arranged in rows. */
  perRow: 2,
  /** Bare canvas between two papers of a row. */
  rowGutter: 4,
} as const;
