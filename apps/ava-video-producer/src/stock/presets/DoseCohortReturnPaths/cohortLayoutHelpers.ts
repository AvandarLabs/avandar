/** Where everyone waits before the first visit. */
export const BASELINE_X = 285;
const COLUMN = { first: 380, step: 155 };
const ROW = { first: 175, step: 40 };

/**
 * What is where in a cell, from the center of its column and the height of
 * its row. A mark and a figure stand side by side, so neither reaches into
 * the row above or below.
 */
export const CELL = {
  /** The center of the mark of an outcome. */
  markX: -10,
  /** The middle of the mark, level with the middle of a figure. */
  markY: 1,
  /** The figure of a person who is there. */
  figureX: 10,
  /** Half the width of an arch. */
  reach: 22,
  /** The ground everyone in the row stands on. */
  ground: 15,
};

/** The center of a visit's header, fraction, arches and cells. */
export function getColumnX(visitIndex: number): number {
  return COLUMN.first + visitIndex * COLUMN.step;
}

/** The height a row's figure is drawn at. */
export function getRowY(row: number): number {
  return ROW.first + row * ROW.step;
}
