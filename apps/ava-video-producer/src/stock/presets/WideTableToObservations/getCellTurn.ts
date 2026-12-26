/** The frames on which the cells of the wide table become rows. */
export const OBSERVATION_CUES = {
  /** The wide table can be read in full. */
  read: 12,
  /** The result appears: its heads over an empty body. */
  result: 32,
  /** The first cell is marked. */
  mark: 44,
  /** Heads and mark can be seen in full, whatever the theme's motion is. */
  ready: 54,
  /** The first cell has its turn. */
  rows: 57,
  /** The missing cells are counted, and nothing moves any more. */
  count: 111,
};

/** The first and the last frame of something that has its turn. */
export type Turn = { from: number; last: number };

/** Two subjects with two measures each. */
const NUM_CELLS = 4;

/**
 * The turn of one cell, by its place in the order of the rows. All turns
 * follow each other without a gap, up to the count of missing cells.
 */
export function getCellTurn(order: number): Turn {
  const { rows, count } = OBSERVATION_CUES;
  const getStart = (index: number): number => {
    return rows + Math.floor((index * (count - rows)) / NUM_CELLS);
  };
  return { from: getStart(order), last: getStart(order + 1) - 1 };
}
