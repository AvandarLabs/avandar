/** Where everything stands on the 960 by 600 stage. */
export const EXPERIMENT_PLACES = {
  /** The upper edge of the ruler, from zero to its largest distance. */
  ruler: { x: 450, y: 440, width: 430, tick: 8 },
  /** The ramp ends where the ruler starts. */
  ramp: { x: 396, y: 400 },
  /** The ball, which rolls on the upper edge of the ruler. */
  ballRadius: 7,
  /** Each learner walks in a lane of their own, from the first one down. */
  lanes: { first: 130, step: 76 },
  /** Where a pole stands until its learner sets out. */
  start: 430,
  /** A flag around the middle of its lane, and the learner who holds it. */
  flag: { top: -24, foot: 18, width: 26, depth: 21 },
  /** How far behind the pole the learner stands, and where they hold it. */
  learner: { behind: 25, size: 32, hand: 8 },
  /** The columns of a learner's row, left of the lanes. */
  row: {
    ordinal: { x: 40, width: 20 },
    name: { x: 62, width: 116 },
    value: { x: 195, width: 196 },
  },
} as const;

/** The middle of a learner's lane. */
export function getLaneY(index: number): number {
  const { first, step } = EXPERIMENT_PLACES.lanes;
  return first + index * step;
}
