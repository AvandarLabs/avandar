/** Fixed sizes of the panels and of what stands around them. */

/** The middle of the stage, between both panels. */
export const CENTER_X = 480;
/** The width of a panel. */
export const PANEL_WIDTH = 380;
/** From the stage's middle to the middle of a panel, once they are apart. */
export const PANEL_REACH = 244;
/** The least room between the panels while the question mark is there. */
export const LEAST_OPENING = 40;
/** Where the question mark stands on its baseline, between the panels. */
export const MARK_PLACE = {
  /** The middle of the stage. */
  x: 480,
  /** Its baseline. */
  y: 270,
};
/** The width claims and contexts are set in. */
export const COLUMN_WIDTH = 360;
/** Between a claim's letters and those of its context. */
export const PAIR_GAP = 16;
/** From the panels down to the brace's bar. */
export const BRACE_DROP = 12;
/** From the brace's bar down to its tip. */
export const BRACE_TIP = 14;
/**
 * The widest the divider and the brace are drawn. Words stand close to them,
 * so a theme's heaviest lines stop before those.
 */
export const MAX_LINE_WIDTH = 8;
