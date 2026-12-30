/** Fixed sizes of the cards, the rail and what stands on them. */

/** The width all cards share, which is also the length of the rail. */
export const DECK = {
  /** The first card's left edge. */
  left: 40,
  /** The last card's right edge. */
  right: 920,
  /** The space between two cards. */
  gap: 14,
};
/** The middle of the stage and of the rail. */
export const CENTER_X = 480;
/** The height of every card. */
export const CARD_HEIGHT = 130;
/** From the top of a card to the first baseline its reason is measured at. */
export const REASON_ASCENT = 24;
/** The type size of a reason. */
export const REASON_FONT_SIZE = 14;
/** From a reason's column to either side of its card. */
export const REASON_INSET = 8;
/** From the rail to the cards under it: the length of a post. */
export const POST_LENGTH = 40;
/** Between a stub and the letters it points at. */
export const STUB_GAP = 4;
/** From the rail up to the connective's letters. */
export const CONNECTIVE_RISE = 33;
/** From the connective's letters up to the conclusion's. */
export const CONCLUSION_GAP = 20;
/** How far the conclusion rises into its place. */
export const CONCLUSION_RISE = 8;
/**
 * The widest the rail is drawn. Cards and words stand on both sides, so a
 * theme's heaviest lines stop before those.
 */
export const MAX_RAIL_WIDTH = 10;
/**
 * How much of a post or a stub shows on its first frame, past the card or the
 * rail it grows from, so that its cue is seen.
 */
export const FIRST_LENGTH = 5;
/** The widest a post, a stub or a bracket is drawn. */
export const MAX_LINE_WIDTH = 8;
