/** A spot on the stage, or a pair of coordinates in a grid. */
export type Point = Readonly<{ x: number; y: number }>;

/** The grid the landmarks are given in, or the one they are looked up in. */
export type GridName = "source" | "target";

/** The direction in which a coordinate counts. */
export type Axis = "x" | "y";

/** Both of them, x first. */
export const AXES = ["x", "y"] as const satisfies readonly Axis[];

/** The square of either grid. Its lower edge is its highest y. */
export const GRID = {
  /** Left edges. */
  left: { source: 65, target: 555 },
  /** Its upper edge. */
  top: 185,
  /** Its width and height. */
  size: 240,
  /** Of one schematic unit. */
  unit: 2.4,
  /** The highest coordinate. */
  most: 100,
} as const;

/** The coordinates that have a line in either grid. */
export const TICKS = [0, 20, 40, 60, 80, 100] as const;

/** Half the width of a mark, up to the middle of its outline. */
export const MARK_REACH = {
  /** With its number inside. A diamond has less room than a circle. */
  numbered: { source: 10, target: 13 },
  /** With its number beside it, or without one. */
  plain: { source: 7.5, target: 9 },
} as const;

/** The columns of the list under the grids, one for each landmark. */
export const LIST = {
  /** The left edge of the first column. */
  left: 40,
  /** From one column to the next. */
  pitch: 220,
  /** From the left edge of a column to the middle of its marks. */
  mark: 14,
  /** From the left edge of a column to its coordinates. */
  pair: 36,
  /** The heights of the middles of its two marks. */
  middle: { source: 516, target: 558 },
} as const;

/** Half the height of a digit, in parts of its size. */
export const DIGIT_MIDDLE = 0.36;

/** The spot on the stage of a pair of coordinates in one of the grids. */
export function getStagePoint({
  grid,
  at: { x, y },
}: Readonly<{ grid: GridName; at: Point }>): Point {
  return {
    x: GRID.left[grid] + x * GRID.unit,
    y: GRID.top + y * GRID.unit,
  };
}
