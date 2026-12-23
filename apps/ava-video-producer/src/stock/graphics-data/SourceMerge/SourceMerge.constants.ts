/** Vertical distance between source cards in the merge diagram. */
export const SOURCE_STEP = 132;
/** Width of each merge diagram source card. */
export const SOURCE_WIDTH = 226;
/** Height of each merge diagram source card. */
export const SOURCE_HEIGHT = 86;
/** Frame at which the first source edge starts drawing in. */
export const SOURCE_EDGE_CUE = 24;
/** Frames between successive source edges starting to draw. */
export const SOURCE_EDGE_STEP = 3;
/** Center of the merge junction in canvas pixels. */
export const MERGE = {
  /** X exposed by `MERGE`. */
  x: 508,
  /** Y exposed by `MERGE`. */
  y: 323,
};
/** Dimensions and top offset of the merged destination card. */
export const DESTINATION = {
  /** Y exposed by `DESTINATION`. */
  y: 233,
  /** Width exposed by `DESTINATION`. */
  width: 234,
  /** Height exposed by `DESTINATION`. */
  height: 180,
};
/** How far a traveling dot reaches past each side of its line. */
export const DOT_REACH = 2.5;
/** Path data for the merge junction arrow glyph. */
export const MERGE_GLYPH =
  "M493 314 L508 329 L523 314 M508 300 V329 M508 329 V344";
/**
 * The one cue schedule every part of the merge reads. Contacts take the
 * first slots for smaller source counts, the hub confirms in the same
 * window for every count, and the single output launches only after that.
 */
/** Frame the first traveling contact leaves its source on. */
export const TRAVEL_FROM = 38;
/** Contact frame per source position, in reading order. */
export const CONTACT_FRAMES = [62, 69, 76] as const;
/** First frame of the hub's one confirmation. */
export const HUB_CONFIRM_FROM = 78;
/** Last frame of the hub's one confirmation. */
export const HUB_CONFIRM_TO = 89;
/** Frame the one outgoing trace launches on. */
export const OUTPUT_FROM = 90;
/** Frame the outgoing trace reaches the destination's painted edge. */
export const OUTPUT_CONTACT = 108;
/** Frame the destination card is fully readable by. */
export const DESTINATION_READABLE = 114;
