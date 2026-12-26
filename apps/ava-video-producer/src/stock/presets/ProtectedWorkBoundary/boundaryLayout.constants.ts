/**
 * The most lines a label is ever tried on. Its room decides how many it gets:
 * a theme that sets letters apart needs more until they have moved closer.
 */
export const MOST_LINES = 8;

/** The finite plan: one row of equal blocks. */
export const PLAN = {
  /** Its left edge. */
  x: 50,
  /** Its upper edge. */
  y: 216,
  /** The width that all blocks share. */
  width: 860,
  /** The height of every block. */
  height: 300,
  /** Its right edge. */
  right: 910,
} as const;

/** What stands in a block, from its own upper edge. */
export const BLOCK = {
  /** The upper part, for a commitment, a request, or a pattern. */
  zone: 100,
  /** The side margin of the words. */
  margin: 8,
  /** The first baseline of the words under the zone. */
  wordsY: 118,
  /** Where the words end. */
  wordsBottom: 292,
  /** The most lines of a name, and of what a block is for. */
  maxLines: { name: 5, kind: 6 },
} as const;

/** The card of a request, and of a commitment in its block. */
export const CARD = {
  /** The height of every card. */
  height: 82,
  /** Between the card and each side of its block. */
  gap: 2,
  /** From the upper edge of a block to a card in it. */
  drop: 10,
  /** The upper edge while the card is on its rail. */
  laneY: 68,
  /** From the upper edge to where the hand holds it. */
  hold: 12,
  /** The room of its words, from its own upper left corner. */
  text: { left: 9, right: 5, y: 18, maxLines: 5, bottom: 79 },
} as const;

/** The line over the lane that the request keeps to. */
export const RAIL = {
  /** Its left end, beside the worker. */
  x: 56,
  /** Its height, over the cards. */
  y: 54,
  /** Its right end, over the end of the plan. */
  right: 910,
} as const;

/** The place outside the plan where a request waits. */
export const WAITING = {
  /** Its left edge, beside the worker's hand. */
  x: 60,
  /** Between its outline and the card in it. */
  margin: 8,
  /** The widest it gets, however wide the blocks are. */
  widest: 240,
} as const;

/** The worker in the margin, clear of the lane. */
export const WORKER = {
  /** The shoulder. */
  x: 26,
  /** The height of the shoulder. */
  y: 106,
  /** The size of the figure. */
  size: 72,
  /** Where the hand rests, and where a request appears. */
  hand: { x: 50, y: CARD.laneY + CARD.hold },
  /** The room of the worker's name. */
  label: { x: 14, y: 42, width: 890, maxLines: 1, bottom: 50 },
} as const;

/** The lines over the plan that mark its protected blocks, and their label. */
export const GROUP = {
  /** From the upper edge of the plan up to the line. */
  line: 7,
  /** From the upper edge of the plan up to the label. */
  label: 14,
  /** Between the end of a group and its label. */
  indent: 2,
  /**
   * The narrowest column of the label, unless whole words fit over its own
   * blocks. It has room between the last of eight blocks and the stage's edge.
   */
  narrowest: 154,
  /** How far the label may reach out of the plan at either end. */
  reach: { left: 1, right: 959 },
  /** The most lines of the label. */
  maxLines: 3,
  /** The highest the label may reach, under the lane. */
  top: 160,
} as const;

/** The words that say what came of the request. */
export const RESULT = {
  /** Their column beside a waiting place. */
  width: 250,
  /** Their narrowest column over an agreed block. */
  narrowest: 150,
  /** Their most lines. */
  maxLines: 5,
  /** From a waiting place to its words. */
  gap: 26,
  /** The highest they may reach. */
  top: 74,
  /** Between them and the label that they have to go over. */
  clearance: 6,
} as const;
