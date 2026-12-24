/**
 * The frames of the conflict, in order. A claim never shows without its
 * context, the question mark is gone before the divider starts, and the brace
 * is joined before its words. No theme moves these frames; its tempo only
 * fills the room between them.
 */

/** The question, its mark and two empty panels. */
export const QUESTION_CUE = 12;
/** The question is readable and its mark is there. */
export const QUESTION_READ_BY = 25;
/** The first claim, together with its context. */
export const CLAIMS_CUE = 26;
/** The latest that the second pair may follow the first. */
export const MAX_CLAIM_STEP = 6;
/** Both claims and both contexts are readable. */
export const CLAIMS_READ_BY = 44;
/** The first frame that shows the panels moving apart. */
export const PANELS_PART = 45;
/** The panels are settled. */
export const PANELS_SETTLED = 77;
/** The first frame that shows the question mark leaving. */
export const MARK_LEAVES = 88;
/** Nothing is left of the question mark. */
export const MARK_GONE_BY = 99;
/** The first frame that shows the divider, if there is one. */
export const DIVIDER_CUE = 100;
/** The divider is as high as the panels. */
export const DIVIDER_DRAWN_BY = 110;
/** The first frame that shows the brace. */
export const BRACE_CUE = 105;
/** Both halves of the brace meet. */
export const BRACE_JOINED = 113;
/** The connector and the qualifier under the joined brace. */
export const QUALIFIER_CUE = 114;
/** The connector and the qualifier are readable. */
export const QUALIFIER_READ_BY = 124;
/** The first frame that shows the answered question leaving. */
export const QUESTION_LEAVES = 125;
/** Nothing is left of the question. */
export const QUESTION_GONE_BY = 128;
