import { getSteadyProgress } from "../../../stock/primitives/getSteadyProgress/getSteadyProgress";

type Options = {
  frame: number;
  /** The first frame the line shows on. */
  at: number;
  /** The frame its tip reaches the port on. */
  by: number;
  /** The whole way from the control to the port. */
  total: number;
  /** The part of the way the line covers on its first frame. */
  least: number;
  easing: (progress: number) => number;
};

/**
 * How much of its way a signal's line covers on a frame. It is 0 before `at`,
 * `least` on it, so that the line answers its cue at once, and all of the way
 * from `by` on. It never gets shorter in between, whatever curve a theme names.
 */
export function getSignalLength({
  frame,
  at,
  by,
  total,
  least,
  easing,
}: Readonly<Options>): number {
  if (frame < at) {
    return 0;
  }
  const start = Math.min(least, total);
  const progress = getSteadyProgress({ frame, from: at, to: by, easing });
  return start + (total - start) * progress;
}
