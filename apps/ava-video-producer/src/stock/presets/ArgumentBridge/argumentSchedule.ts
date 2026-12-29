/**
 * The frames of the argument, in order. Reasons are read before their rail
 * starts, the rail is joined before the connective, and the conclusion comes
 * last. No theme moves these frames; its tempo only fills the room between
 * them.
 */

/** The heading under the cards and the first card. */
export const REASONS_CUE = 12;
/** The latest that one card may follow the one before it. */
export const MAX_REASON_STEP = 8;
/** Every reason is readable. */
export const REASONS_READ_BY = 36;
/** The first frame that shows the rail and the posts. */
export const RAIL_CUE = 46;
/** Every post has reached the rail's height. */
export const POSTS_UP_BY = 60;
/** The rail spans every card. */
export const RAIL_JOINED = 84;
/** The first frame that shows the stub to the connective, and the brackets. */
export const STUB_CUE = 85;
/** The stub has reached the connective's place. */
export const STUB_CONTACT = 98;
/** The words that say how the reasons carry the conclusion. */
export const CONNECTIVE_CUE = 99;
/** The connective is readable. */
export const CONNECTIVE_READ_BY = 110;
/** The conclusion starts to rise off the connective. */
export const CONCLUSION_CUE = 111;
/** The conclusion is in its place and readable. */
export const CONCLUSION_READ_BY = 130;
