/**
 * The cue frames of the replacement. Each step starts only after the one
 * before it ended, at every tempo: a slower theme takes more of its step's
 * room and never moves the next cue.
 */

/** The criterion, the empty slot and the original appear in turn. */
export const CRITERION_CUE = 12;
/** The empty slot, on its own for a moment. */
export const SLOT_CUE = 18;
/** The original, already in the slot. */
export const ORIGINAL_CUE = 24;
/** The frame everything that opens the graphic is readable by. */
export const OPENED_BY = 36;
/** The mark and the status appear on the original, then its reason. */
export const REJECTION_CUE = 37;
/** The reason the original was rejected for. */
export const REJECTION_REASON_CUE = 40;
/** The whole verdict is readable from here on, still in the slot. */
export const REJECTION_READ_BY = 48;
/** The first frame that shows the original leaving the slot. */
export const ORIGINAL_LEAVES = 63;
/** The slot has stood empty for a few frames by here. */
export const SLOT_CLEARED_BY = 82;
/** The first frame that shows the replacement, on its way in. */
export const REPLACEMENT_ENTERS = 86;
/** The replacement is seated. Only now it is shown as selected. */
export const CONTACT_CUE = 103;
/** The frame the selected look, its status and its reason are readable by. */
export const SELECTION_READ_BY = 116;
/** The link follows contact, from its first frame to its last. */
export const LINK_CUE = 104;
/** The link touches the slot. */
export const LINK_COMPLETE_BY = 117;
