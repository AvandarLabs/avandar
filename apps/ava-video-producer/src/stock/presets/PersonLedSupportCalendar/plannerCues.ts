/** The frames on which someone takes the visit, lets go of it, or agrees. */
export const PLANNER_CUES = {
  /** The worker sets out with the visit. */
  brought: 24,
  /** The person reaches for its tab. */
  reached: 28,
  /** The visit rests beside the commitment that has its time already. */
  proposed: 36,
  /** The person has the tab in hand, and the worker lets go. */
  handed: 40,
  /** The worker's hand is away, and the person moves the visit. */
  moved: 52,
  /** The visit is in its new cell, and the person lets go. */
  docked: 100,
  /** The worker reaches for the visit where the person has put it. */
  answered: 104,
  /** The time is agreed. */
  agreed: 120,
  /** The agreed words are fully there under every theme, and hands go back. */
  settled: 128,
  /** Every hand is back. */
  rested: 140,
} as const;
