/** Points of the curve read for each frame. */
const KNOTS_PER_FRAME = 4;

/**
 * Eased progress between two frames that never runs backward, on whole
 * frames or between them.
 *
 * A theme's curve may dip, overshoot or double back. `NodeTraversal` moves
 * its marker and route tip from this progress, and the marker must keep
 * going the way it set out because a docked node accents on arrival. So
 * the curve only supplies the farthest point reached by each knot, and
 * progress runs straight from one of those to the next.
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
