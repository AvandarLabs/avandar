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
/** Shortest an arrowhead is drawn along its line, where the line has room. */
export const ARROWHEAD_LENGTH = 9;
/** Narrowest half width of an arrowhead across its line. */
export const ARROWHEAD_HALF_WIDTH = 4;
/** Arrowhead length per unit of its line's stroke width. */
export const ARROWHEAD_LENGTH_PER_STROKE = 4.5;
/** Arrowhead half width per unit of its line's stroke width. */
export const ARROWHEAD_HALF_WIDTH_PER_STROKE = 2;
/** Shortest run of a broken edge, per unit of stroke, that reads as a line. */
export const MIN_RUN_PER_STROKE = 3;
/** Clear space between a node's text and any edge, node or other text. */
export const LABEL_CLEARANCE = 3;
/** The width a node's detail has to itself, whatever type it is set in. */
export const DETAIL_WIDTH = 170;
/** Space between a node's perimeter and text that starts or ends beside it. */
export const LABEL_SIDE_GAP = 8;

/** The length a shaft is normalized to, so one dash can draw it on. */
export const DRAW_ON_LENGTH = 1;
