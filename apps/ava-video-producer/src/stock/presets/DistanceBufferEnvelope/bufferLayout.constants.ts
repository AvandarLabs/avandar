/** A spot on the stage. */
export type StagePoint = { x: number; y: number };

/** The square in which the points lie. */
export const PLOT = {
  /** Left edge of its frame. */
  x: 40,
  /** Top edge of its frame. */
  y: 182,
  /** Of a side of its frame. */
  size: 376,
  /** From its frame to the first and the last unit. */
  inset: 8,
  /** Of one schematic unit. */
  unit: 3.6,
} as const;

/** The rows of the table and of the result beside it. */
export const ROWS = {
  /** First baseline of the first row. */
  y: 282,
  /** From one row to the next. */
  pitch: 48,
  /** From a baseline to the middle of the mark beside it. */
  middle: -4,
} as const;

/** Half the width of a mark in the plot, up to the middle of its outline. */
export const MARK_REACH = 7.25;

/** The radius of a copy, which covers the mark that it leaves. */
export const COPY_RADIUS = 8;

/** Where the copies lie in the result. */
export const RESULT_X = 700;

/** The spot of a place that is given in schematic units. */
export function getStagePoint({ x, y }: Readonly<StagePoint>): StagePoint {
  return {
    x: PLOT.x + PLOT.inset + x * PLOT.unit,
    y: PLOT.y + PLOT.inset + y * PLOT.unit,
  };
}

/** Where a copy lies in the result, by the order it arrives in. */
export function getResultPoint(rank: number): StagePoint {
  return { x: RESULT_X, y: ROWS.y + ROWS.middle + rank * ROWS.pitch };
}
