/** One point of the drawing, in canvas units. */
export type RacePoint = { x: number; y: number };

/** A closed shape, listed corner by corner. */
export type RaceShape = readonly RacePoint[];

/** One straight piece of a line. */
export type RaceSegment = { from: RacePoint; to: RacePoint };

/** A rectangle: the row of one bar, or a part of it. */
export type BarBox = {
  left: number;
  right: number;
  top: number;
  bottom: number;
};

/**
 * A stretch of height that belongs to one bar, named by its position. A cell
 * is the height that the same bars share. A bar has at most one run in it.
 */
export type BarRun = {
  index: number;
  cell: number;
  top: number;
  bottom: number;
};

/** The height kept free for the leader of a bar, from that bar's end on. */
export type LeaderLane = {
  index: number;
  /** The middle of the leader. */
  y: number;
  /** From there to either side of the lane. */
  half: number;
};
