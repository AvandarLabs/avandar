/** The frames on which someone takes the visit, lets go of it, or agrees. */
export const PLANNER_CUES = {
  /** The worker sets out with the visit, and the person to meet it. */
  brought: 24,
  /** The visit rests beside the commitment that has its time already. */
  proposed: 36,
  /** The person has the tab in hand, and the worker lets go. */
  handed: 40,
  /** The worker's hand is away, and the person moves the visit. */
  moved: 52,
  /** The visit is in its new cell. The person lets go, the worker reaches. */
  docked: 100,
  /** The time is agreed. */
  agreed: 120,
  /** Both people have seen the agreement, and the worker's hand goes back. */
  settled: 128,
  /** Every hand is back. */
  rested: 140,
} as const;
