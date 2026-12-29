/** Where people, sheets and tasks stand on the 960 by 600 stage. */
export const RETURN_PLACES = {
  /** The desk, and the side table the learner goes to and comes back from. */
  tables: {
    y: 283,
    footY: 412,
    desk: { left: 56, right: 668 },
    side: { left: 700, right: 930 },
  },
  /** The learner at the desk. */
  learner: { x: 120, y: 254, size: 56 },
  /** The first sheet, in their hand. The others follow one step apart. */
  sheet: { x: 175, y: 244, width: 40, height: 52, step: 50 },
  /** How far the side table is, and how high the way there rises. */
  way: { length: 600, rise: 36 },
  /** The tasks lie in a row in front of the desk. */
  task: { x: 96, y: 372, width: 44, height: 46, step: 200, tableY: 399 },
  /** The teacher waits here, and stands beside each task to lay it down. */
  teacher: { homeX: 230, y: 372, size: 56, beside: 52 },
} as const;
