/** Points of the curve read for each frame. */
const KNOTS_PER_FRAME = 4;

/**
 * Eased progress from 0 to 1 between two frames that never runs backward or
 * past 1, on whole frames or between them.
 *
 * A theme's curve may dip, overshoot or double back. Use this for anything
 * that must keep going the way it set out, for example an object that would
 * otherwise back into its neighbor or slide past the slot it lands in.
 */
export function getForwardProgress({
  frame,
  from,
  to,
  easing,
}: Readonly<{
  frame: number;
  from: number;
  to: number;
  easing: (progress: number) => number;
}>): number {
  if (frame <= from) {
    return 0;
  }
  if (frame >= to) {
    return 1;
  }
  // The curve only supplies the farthest point reached by each knot, and
  // progress runs straight from one of those to the next. A straight line
  // between rising points rises, whatever the curve does between them.
  const position = (frame - from) * KNOTS_PER_FRAME;
  const lastKnot = Math.floor(position);
  const values = Array.from({ length: lastKnot + 2 }, (_, knot) => {
    const progress = Math.min(1, knot / (KNOTS_PER_FRAME * (to - from)));
    return Math.min(1, easing(progress));
  });
  const reached = Math.max(0, ...values.slice(0, -1));
  const reachedNext = Math.max(reached, ...values.slice(-1));
  return Math.min(
    reachedNext,
    reached + (reachedNext - reached) * (position - lastKnot),
  );
}
