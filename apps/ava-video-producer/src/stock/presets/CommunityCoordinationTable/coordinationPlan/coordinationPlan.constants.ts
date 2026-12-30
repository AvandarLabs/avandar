import type { StagePoint } from "./coordinationPlan.types";

type Size = { width: number; height: number };

/** Where the planning table stands on the stage. */
export const TABLE: Readonly<StagePoint> & Readonly<Size> = {
  x: 330,
  y: 135,
  width: 300,
  height: 355,
};

/** The radius of the outline around each place on the map. */
export const PLACE_RADIUS = 25;

/** Half the size of a team marker without its outline. */
export const MARKER_HALF: Readonly<Size> = {
  /** Half the width. */
  width: 7,

  /** Half the height. */
  height: 9,
};

/** The thickest outline a marker keeps before two neighbors would touch. */
export const MARKER_LINE_CAP = 3;

/** Half the size of a marker with the thickest outline it can have. */
export const MARKER_REACH: Readonly<StagePoint> = {
  x: MARKER_HALF.width + MARKER_LINE_CAP / 2,
  y: MARKER_HALF.height + MARKER_LINE_CAP / 2,
};

/** The radius of the ring around a place letter. */
export const LETTER_RADIUS = 9;

/** The radius of the grip at the end of a planning rod. */
export const ROD_TIP_RADIUS = 2;

/** The height at which the people hold their planning rods. */
export const ROD_FOOT_Y = 475;

/**
 * How far left and right the handler can hold the foot of the rod. The left
 * end leaves room for the representative, and the right end for the last row.
 */
export const ROD_FOOT_RANGE: Readonly<{ left: number; right: number }> = {
  left: 360,
  right: 597,
};
