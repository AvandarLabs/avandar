/**
 * The frames on which something changes. They are the same in every theme: a
 * theme's tempo changes how long things move, never when they arrive.
 */
export const LUNCH_CUES = {
  /** The first component sets out for the trays. */
  serve: 36,
  /** From one component to the next, and how long food is on its way. */
  turn: 12,
  /** All food is served. What is missing shows, and the trays move up. */
  settle: 88,
  /** The trays are at their places, and the tally counts them. */
  tally: 108,
} as const;

/** When a component sets out, and when it lands on the trays. */
export function getServingFrames(index: number): {
  start: number;
  contact: number;
} {
  const start = LUNCH_CUES.serve + index * LUNCH_CUES.turn;
  return { start, contact: start + LUNCH_CUES.turn };
}
