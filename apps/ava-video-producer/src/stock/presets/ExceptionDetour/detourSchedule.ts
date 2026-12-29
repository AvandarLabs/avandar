/**
 * The cue frames of the detour. Each step starts only after the one before it
 * ended, at every tempo: a slower theme takes more of its step's room and
 * never moves the next cue.
 */

/** The rule, its usual route and the named case appear in turn. */
export const RULE_CUE = 12;
/** The usual route, its words and the gate. */
export const ROUTE_CUE = 15;
/** The named case at the start of the route. */
export const CASE_CUE = 20;
/** The frame everything that opens the graphic is readable by. */
export const OPENED_BY = 30;
/** The first frame that shows the case on its way to the junction. */
export const APPROACH_CUE = 31;
/** The case has reached the junction at the latest here, and stands still. */
export const SEATED_BY = 52;
/**
 * The exception and the condition this case meets are named, and the latch
 * starts to open along the branch.
 */
export const EXCEPTION_CUE = 53;
/** The card at the end of the branch, before the case sets out for it. */
export const DESTINATION_CUE = 60;
/** The exception is readable and the latch is open from here on. */
export const EXCEPTION_READ_BY = 66;
/** The first frame that shows the case and its trace on the branch. */
export const DEPARTURE_CUE = 74;
/** The usual route past the switch has stepped back by here. */
export const ROUTE_DIMMED_BY = 88;
/** The case docks at the card. From here on its name stands at the card. */
export const CONTACT_CUE = 118;
/** The card is in focus. */
export const RESOLVED_BY = 126;
