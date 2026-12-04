import type { StockObstacleBox } from "../../primitives/getBoundsClearedOfObstacles";

/** Fixed size for cargo heading size. */
export const CARGO_HEADING_SIZE = 16;

/** Fixed size for cargo label size. */
export const CARGO_LABEL_SIZE = 14;

/** Half a diagonal hairline's stroke, projected onto each axis. */
const DIAGONAL_HALF_STROKE = 0.5 / Math.SQRT2;

/** Ink boxes of the three parcel symbols in the parcel's own coordinates. */
export const CARGO_SYMBOL_BOXES: Record<
  "grain" | "blanket" | "tool",
  StockObstacleBox
> = {
  grain: {
    xMin: -14 - DIAGONAL_HALF_STROKE,
    xMax: -4 + DIAGONAL_HALF_STROKE,
    yMin: -11 - DIAGONAL_HALF_STROKE,
    yMax: 0,
  },
  blanket: { xMin: -14.5, xMax: -3.5, yMin: -10.5, yMax: 0.5 },
  tool: {
    xMin: -13 - DIAGONAL_HALF_STROKE,
    xMax: -1 + DIAGONAL_HALF_STROKE,
    yMin: -12 - DIAGONAL_HALF_STROKE,
    yMax: DIAGONAL_HALF_STROKE,
  },
};
