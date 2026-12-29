/** The two halves of the transaction, from left to right. */
export const OUTBOX_SIDES = ["local", "journal"] as const;

/** One of the two halves of the transaction. */
export type OutboxSide = (typeof OUTBOX_SIDES)[number];

/** The left edge of the cards of each half. */
export const OUTBOX_LEFT = {
  /** The record. */
  local: 100,
  /** The journal. */
  journal: 540,
} as const satisfies Record<OutboxSide, number>;

/** The one frame around both halves. */
export const OUTBOX_FRAME = {
  /** Its left edge. */
  left: 70,
  /** Its upper edge, on which the clamp closes. */
  top: 140,
  /** From its left edge to its right one. */
  width: 820,
  /** From its upper edge to its lower one. */
  height: 360,
  /** The line between the halves. */
  middle: 480,
} as const;

/** The cards of the lasting state, one in each half. */
export const OUTBOX_LASTING = {
  /** Their upper edge. */
  top: 230,
  /** From there to their lower edge. */
  height: 116,
} as const;

/** The cards of the drafts, under those of the lasting state. */
export const OUTBOX_DRAFT = {
  /** Their upper edge. */
  top: 364,
  /** From there to their lower edge. */
  height: 120,
} as const;

/** The room for words on a card, from its own edges. */
export const OUTBOX_CARD = {
  /** The width of every card. */
  width: 320,
  /** From the left edge to the words. */
  inset: 12,
  /** The width of a line of words. */
  wordsWidth: 296,
} as const;
