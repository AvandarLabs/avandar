/** Points of the curve read for each frame, so half frames also hold. */
const SAMPLES_PER_FRAME = 4;

/**
 * Eased progress between two frames that never runs backward: the farthest
 * the curve has come so far, from 0 to 1.
 *
 * A theme's curve may dip, overshoot or double back. `getUnitPoseFromRoute`
 * and `SessionCarrier` need whatever they move to keep going the way it set
 * out, because the space behind it may already belong to something else.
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
  const numSamples = Math.floor((frame - from) * SAMPLES_PER_FRAME) + 1;
  const reached = Array.from({ length: numSamples }, (_, index) => {
    return easing(index / (SAMPLES_PER_FRAME * (to - from)));
  });
  const current = easing((frame - from) / (to - from));
  return Math.min(1, Math.max(0, current, ...reached));
}
