type GetRefreshStepCueOptions = {
  cue: number;
  end: number;
  index: number;
  numSteps: number;
  /** The frames one of them takes to appear. */
  needed: number;
  /** From one to the next, as the theme spreads them. */
  stagger: number;
};

/**
 * The frame on which one of several cases answers a cue, from the first case
 * down. The last one still has the time it needs before the end.
 */
export function getRefreshStepCue({
  cue,
  end,
  index,
  numSteps,
  needed,
  stagger,
}: Readonly<GetRefreshStepCueOptions>): number {
  const mostStagger = Math.max(0, end - needed - cue) / (numSteps - 1);
  return cue + index * Math.min(stagger || 0, mostStagger);
}
