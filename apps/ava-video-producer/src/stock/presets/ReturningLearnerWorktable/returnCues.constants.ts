/** The frames on which each step of the absence and the return happens. */
export const RETURN_CUES = {
  /** The learner leaves the desk with the earlier work. */
  leave: 28,
  /** Both are at the side table. The time away starts here. */
  away: 48,
  /** They set out on the same way back. */
  back: 68,
  /** They are at the desk. The return session starts here. */
  desk: 91,
  /** The teacher starts toward the place of the first task. */
  approach: 92,
  /** Each task touches the table, in the order of the input. */
  contacts: [105, 121, 137],
  /** Nothing moves from here on. */
  settled: 138,
} as const;
