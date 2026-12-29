import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";

/** The least share of the way that is done when that share of time is over. */
const LEAST_HEADWAY = 0.2;

/**
 * Eased progress from 0 to 1 that can be seen on the first frame after its
 * cue. A theme's curve may hardly set out at first, and then something that
 * has to answer at once, such as a tray that tips, would seem to stand still.
 */
export function getAnsweringProgress(
  span: Readonly<Parameters<typeof getSteadyProgress>[0]>,
): number {
  const { frame, from, to } = span;
  const elapsed = Math.max(0, Math.min(1, (frame - from) / (to - from)));
  return Math.max(getSteadyProgress(span), LEAST_HEADWAY * elapsed);
}
