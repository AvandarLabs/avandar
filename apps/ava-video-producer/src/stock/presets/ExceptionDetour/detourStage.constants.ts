/** Fixed places of the rule, its usual route, the gate and the case. */

/** Where the usual route starts and ends. The junction is on it. */
export const USUAL_ROUTE = "M100 300 H880";
/** Where the case first stands on the route. */
export const CASE_START_X = 100;
/** The radius of the case. */
export const CASE_RADIUS = 8;
/** The mark at the end of the usual route. */
export const REFERENCE = {
  /** On the route, before its end. */
  cx: 865,
  /** The height of the route. */
  cy: 300,
  /** A little smaller than the case. */
  r: 7,
};
/**
 * How far short of the card's border the case's middle comes before contact:
 * its radius, the border's outer half and a gap that no hand-drawn border
 * closes. It docks from there on the contact frame itself.
 */
export const DOCKING_REACH = 11;
/** How far the gate's post reaches on either side of the route. */
export const POST_REACH = 50;
/**
 * The widest a route, the post and the latch are drawn. Words stand on both
 * sides of them, so a theme's heaviest lines stop where those begin.
 */
export const MAX_LINE = 10;
/** The exception's card. Its left edge is where the branch ends. */
export const CARD = {
  /** The left edge. */
  x: 690,
  /** Room for an outcome's longest word. */
  width: 220,
  /** The height unless the case's name needs some of it. */
  height: 112,
};
