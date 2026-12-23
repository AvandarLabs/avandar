/**
 * Compositions hold nested stock graphics on frame 150. The route must be
 * complete by then, including when a slow tempo stretches its draw duration.
 */
export const ROUTE_SETTLED_AT = 150;
/** Authored NodeTraversal rendering token. */
export const EDGE_CUE = 14;
/** Authored NodeTraversal rendering token. */
export const ROUTE_LINE_CUE = 25;
/** Authored NodeTraversal rendering token. */
export const CAPTION_CUE = 80;

/** The entrance cue for NodeTraversal nodes. */
export const TRAVERSAL_ARRIVAL_CUE = 12;

/** First travel frame of the authored walk; the graph settles before it. */
export const TRAVEL_WINDOW_START = 44;
/** Last dock frame of the authored walk, whatever its hop count. */
export const LAST_DOCK_FRAME = 134;
/** Travel frames of each hop in a four-hop walk. */
export const FOUR_HOP_TRAVEL_FRAMES = 18;
/** Dwell frames after each dock in a four-hop walk. */
export const FOUR_HOP_DWELL_FRAMES = 6;
/** Shortest travel a hop of any other length may take. */
export const MIN_TRAVEL_FRAMES = 8;
/** Shortest dwell after an intermediate dock in any other length. */
export const MIN_DWELL_FRAMES = 3;
/** Sideways shift that keeps a reciprocal edge pair from overlapping. */
export const RECIPROCAL_OFFSET = 6;
/** Length of a neutral edge's direction chevron along its line. */
export const ARROWHEAD_LENGTH = 9;
/** Half width of a neutral edge's direction chevron across its line. */
export const ARROWHEAD_HALF_WIDTH = 4;
