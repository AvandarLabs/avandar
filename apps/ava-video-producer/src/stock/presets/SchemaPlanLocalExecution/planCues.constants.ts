/** The frames on which each step starts and stands. */
export const PLAN_CUES = {
  /** The question goes over to the planner, level with its lane. */
  ask: { cue: 28, last: 41 },
  /** It goes down to its place there, so that the lane is free again. */
  receive: { cue: 42, last: 47 },
  /** The words about what the planner got. */
  received: { cue: 48, last: 54 },
  /** The plan appears at the planner. */
  plan: { cue: 68, last: 78 },
  /** The plan goes back to the device. */
  answer: { cue: 82, last: 104 },
  /** The rows are marked one after the other, all in one pass. */
  mark: { cue: 111, last: 129 },
  /** The sum and the closing words, whole on their first frame. */
  result: 130,
} as const;

/** How long the color of one marked row takes. */
export const MARK_FRAMES = 4;
