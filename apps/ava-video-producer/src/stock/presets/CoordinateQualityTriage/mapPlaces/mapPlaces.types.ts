/** A place on the canvas. */
export type Point = { x: number; y: number };

/** The rows that share one place on the map. */
export type PlaceOnMap = {
  point: Point;
  /** The rows by their place in the input, the first one to arrive first. */
  rows: number[];
};

/** A line of level and upright parts, from corner to corner. */
export type Line = readonly Point[];
