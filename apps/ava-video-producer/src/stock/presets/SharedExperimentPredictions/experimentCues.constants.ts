/** The frames on which each step of the experiment happens. */
export const EXPERIMENT_CUES = {
  /** No learner sets out sooner than this. */
  setOut: 30,
  /** The first flag lands here, and each further one so much later. */
  landing: { first: 48, every: 6 },
  /** All flags stand. The ball is let go. */
  release: 84,
  /** The ball leaves the ramp at the zero of the ruler. */
  join: 94,
  /** It has stopped. The result shows, and nothing moves from here on. */
  stop: 116,
} as const;

/** The frame on which a learner's flag lands, by their place in the input. */
export function getLandingFrame(index: number): number {
  const { first, every } = EXPERIMENT_CUES.landing;
  return first + index * every;
}
