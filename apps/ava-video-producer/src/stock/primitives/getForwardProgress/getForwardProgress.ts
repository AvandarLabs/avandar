import { setBoundedCacheEntry } from "../../../textMetrics/setBoundedCacheEntry/setBoundedCacheEntry";
import { getOrInsertCacheEntry } from "../../caching/getOrInsertCacheEntry";

type EasingFunction = (progress: number) => number;

/** Points of the curve read for each frame. */
const KNOTS_PER_FRAME = 4;
/** Most leg lengths kept for one curve. */
const MAX_LENGTHS = 128;

/**
 * The farthest point reached by each knot, by curve and by leg length. Every
 * list goes as far as a frame has asked for, because a leg may never end.
 */
const REACHED = new WeakMap<EasingFunction, Map<number, number[]>>();

/** The farthest point a curve has reached by one knot of a leg. */
function _getReachedByKnot({
  easing,
  length,
  knot,
}: Readonly<{
  easing: EasingFunction;
  length: number;
  knot: number;
}>): number {
  const lengths = getOrInsertCacheEntry({
    cache: REACHED,
    key: easing,
    create: () => {
      return new Map<number, number[]>();
    },
  });
  const reached = lengths.get(length) ?? [];
  if (reached.length === 0) {
    setBoundedCacheEntry({
      cache: lengths,
      key: length,
      value: reached,
      maxEntries: MAX_LENGTHS,
    });
  }
  /* oxlint-disable-next-line avandar/require-imperative-reason --
     The list grows as it is walked, and only as far as this knot: a leg
     that never ends has no last knot. */
  while (reached.length <= knot) {
    const progress = Math.min(1, reached.length / (KNOTS_PER_FRAME * length));
    reached.push(Math.max(reached.at(-1) ?? 0, Math.min(1, easing(progress))));
  }
  return reached[knot];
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
  const length = to - from;
  const reached = _getReachedByKnot({ easing, length, knot: lastKnot });
  const reachedNext = _getReachedByKnot({ easing, length, knot: lastKnot + 1 });
  return Math.min(
    reachedNext,
    reached + (reachedNext - reached) * (position - lastKnot),
  );
}
