/** From one row of slips and contacts to the next. */
const PITCH = 120;

type Slip = {
  /** The left edge of every slip. */
  x: number;
  /** The top of the first row. */
  y: number;
  /** From the left edge to the edge its link leaves from. */
  width: number;
  /** The height of a row, for slips and contacts alike. */
  height: number;
};

type Card = {
  /** The left edge of a contact that stands ready. */
  readyX: number;
  /** The left edge of a contact in its hold place. */
  heldX: number;
  /** From the edge its link ends at to the edge the worker holds. */
  width: number;
  /** The height of its row. */
  height: number;
};

/** The first permission's row, and the size of a slip. */
export const SLIP: Slip = { x: 104, y: 128, width: 340, height: 112 };

/** A planned contact, where it stands ready and where it is held. */
export const CARD: Card = {
  readyX: 484,
  heldX: 564,
  width: 308,
  height: SLIP.height,
};

/** The room between the edge of a slip or a card and its words. */
export const CARD_PADDING = 8;

/** Where the participant stands, beside the slips. */
export const PARTICIPANT_X = 76;

/**
 * How far the worker stands from the card they move. It keeps them clear of
 * the corners of a hold place too.
 */
export const WORKER_GAP = 25;

/** Where the row of a slip or a contact starts. */
export function getRowTop(index: number): number {
  return SLIP.y + index * PITCH;
}

/** The height at which links and hands meet a row. */
export function getRowMiddle(index: number): number {
  return getRowTop(index) + SLIP.height / 2;
}
