import { setBoundedCacheEntry } from "../../../textMetrics/setBoundedCacheEntry/setBoundedCacheEntry";
import { getOrInsertCacheEntry } from "../../caching/getOrInsertCacheEntry";

type EasingFunction = (progress: number) => number;

/** Points of the curve read for each frame. */
const KNOTS_PER_FRAME = 4;
/** Most leg lengths kept for one curve. */
const MAX_LENGTHS = 128;

/** The farthest point reached by each knot, by curve and by leg length. */
const REACHED = new WeakMap<EasingFunction, Map<number, readonly number[]>>();

/** The farthest point a curve has reached by each knot of a leg. */
function _getReachedByKnot({
  easing,
  length,
}: Readonly<{ easing: EasingFunction; length: number }>): readonly number[] {
  const lengths = getOrInsertCacheEntry({
    cache: REACHED,
    key: easing,
    create: () => {
      return new Map<number, readonly number[]>();
    },
  });
  const known = lengths.get(length);
  if (known) {
    return known;
  }
  const numKnots = KNOTS_PER_FRAME * length;
  let farthest = 0;
  const reached = Array.from({ length: Math.ceil(numKnots) + 2 }, (_, knot) => {
    farthest = Math.max(
      farthest,
      Math.min(1, easing(Math.min(1, knot / numKnots))),
    );
    return farthest;
  });
  setBoundedCacheEntry({
    cache: lengths,
    key: length,
    value: reached,
    maxEntries: MAX_LENGTHS,
  });
  return reached;
}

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
  easing: EasingFunction;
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
  const reachedByKnot = _getReachedByKnot({ easing, length: to - from });
  const reached = reachedByKnot[lastKnot];
  const reachedNext = reachedByKnot[lastKnot + 1];
  return Math.min(
    reachedNext,
    reached + (reachedNext - reached) * (position - lastKnot),
  );
}
