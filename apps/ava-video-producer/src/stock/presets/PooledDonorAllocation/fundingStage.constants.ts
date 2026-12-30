/** One credit, from the middle of its body. */
export const CREDIT = {
  /** From its middle to its outline. */
  radius: 17,
  /** From one credit to the next one beside it. */
  pitch: 36,
  /** How far its tag hangs down. */
  depth: 21,
} as const;

/** What a donor holds credits on, before and while it tips. */
export const TRAY = {
  /** The middle of the credits on a level tray. */
  creditY: 140,
  /** From there down to the tray. */
  drop: 22,
  /** From the hand to the first place. */
  start: 20,
  /** What stays free after the last credit. */
  spare: 4,
  /** In radians. Steep enough to see, and flat enough to stay over the pool. */
  tipped: 0.22,
  /** From the edge of a donor's column to the hand. */
  inset: 11,
} as const;

/** The columns the donors stand in. */
export const DONORS = {
  /** Where the first column starts. */
  left: 40,
  /** Where the last column ends. */
  right: 950,
  /** Room for a person and a hand beside the credits. */
  aside: 55,
  /** The least width of a column, for its name. */
  narrowest: 130,
  /** The first donor also has to reach past the words of the pool. */
  firstNarrowest: 250,
} as const;

/** The shared pool: words at its left, and an open top over its credits. */
export const POOL = {
  /** Where the pool and its words start. */
  left: 40,
  /** Where the opening starts, after the words. */
  mouth: 248,
  /** Where the pool and its opening end. */
  right: 844,
  /** The height of the opening. */
  top: 226,
  /** What the lowest credits lie over. */
  bottom: 354,
  /** The way along the inside of the pool, over the credits that lie there. */
  laneY: 247,
  /** How far the ways into the pool stay away from the ends of its opening. */
  portInset: 22,
  /** The middle of the first credit. */
  firstX: 288,
  /** The middle of the credits in the lowest row. */
  lowestY: 327,
  /** From one row to the next one over it. */
  rowPitch: 40,
  /** Between the credits of two requests. */
  groupGap: 20,
  /** The most credits of one group that lie in a single row. */
  mostInARow: 7,
} as const;

/** The envelopes of the requests, side by side. */
export const ENVELOPE = {
  /** Where the first envelope starts. */
  left: 40,
  /** The width of all envelopes together. */
  span: 880,
  /** Between two envelopes. */
  gap: 18,
  /** The upper edge of the highest one. */
  top: 450,
  /** From its upper to its lower edge. */
  height: 38,
  /** How much lower each step away from the middle of a fan is. */
  fanStep: 10,
  /** The middle of the first credit, from the left edge. */
  firstX: 20,
  /** The middle of the lowest credits, over the upper edge. */
  rise: 26,
} as const;

/** What the coordinator holds a batch with, around the middles of credits. */
export const BRACKET = {
  /** From the outer credits to the arms. */
  side: 23,
  /** From the lowest credits to the bar. */
  foot: 24,
  /** How far its arms reach over the middle of the upper row. */
  arm: 16,
  /** Its bar on the way between the pool and the envelopes. */
  levelY: 439,
} as const;

/** Where the coordinator waits, beside the pool. */
export const STATION = {
  /** Where the hand is while the coordinator waits. */
  hand: { x: 893, y: 347 },
  /** From the hand to the body, before and after the work. */
  waiting: { x: 12, y: -10 },
  /** From the hand to the body, at work. */
  working: { x: 32, y: -32 },
  /** The highest place of the body at work. */
  highest: 380,
  /** The lowest place of the body at work. */
  lowest: 420,
} as const;
