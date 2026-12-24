import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";

/** What shows on the cue itself, so that the cue frame is never empty. */
const FIRST_OPACITY = 0.4;

type EasingFunction = (progress: number) => number;

/**
 * The opacity of something that answers a cue: nothing before it, plainly
 * visible on its very frame, and full after the theme's duration or at the
 * end of the step's room, whichever comes first.
 */
export function getCueOpacity({
  frame,
  cue,
  fullBy,
  step,
}: Readonly<{
  frame: number;
  cue: number;
  /** The last frame the step may take. */
  fullBy: number;
  /** The theme's duration and curve. */
  step: Readonly<{ duration: number; easing: EasingFunction }>;
}>): number {
  if (frame < cue) {
    return 0;
  }
  const progress = getSteadyProgress({
    frame,
    from: cue,
    to: Math.min(fullBy, cue + step.duration),
    easing: step.easing,
  });
  return FIRST_OPACITY + (1 - FIRST_OPACITY) * progress;
}
