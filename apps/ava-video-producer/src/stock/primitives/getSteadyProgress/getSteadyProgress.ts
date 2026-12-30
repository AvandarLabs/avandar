import { getOrInsertCacheEntry } from "../../caching/getOrInsertCacheEntry";
import { getForwardProgress } from "../getForwardProgress/getForwardProgress";

type EasingFunction = (progress: number) => number;

/** Stretches a curve is read in to find where it makes headway. */
const NUM_STEPS = 256;
/** Falling less than this is rounding, not running back. */
const ROUNDING = 1e-6;
/** The least a stretch has to gain, or the curve is as good as standing. */
const LEAST_GAIN = 0.25 / NUM_STEPS;

/**
 * What is left of each curve, since reading one takes hundreds of samples and
 * every frame of a graphic asks for the same few curves.
 */
const HEADWAYS = new WeakMap<EasingFunction, EasingFunction>();

/**
 * A curve without the stretches in which it gets no further: where it backs
 * off before it sets out, where it turns and runs back on the way, and where
 * it swings past its target. What is left is spread over the whole move. A
 * curve that never runs back is returned as it is.
 */
function _getHeadwayFromCurve(easing: EasingFunction): EasingFunction {
  const heights = Array.from({ length: NUM_STEPS + 1 }, (_, step) => {
    return easing(step / NUM_STEPS);
  });
  const isSteady = heights.every((height, step) => {
    return step === 0 || height >= heights[step - 1] - ROUNDING;
  });
  if (isSteady) {
    return easing;
  }
  const reached = heights.reduce<number[]>(
    (records, height) => {
      const capped = Math.min(1, height);
      return capped >= records[records.length - 1] + LEAST_GAIN
        ? [...records, capped]
        : records;
    },
    [0],
  );
  return (progress) => {
    const position = progress * (reached.length - 1);
    const step = Math.min(reached.length - 2, Math.floor(position));
    const [height, nextHeight] = [reached[step], reached[step + 1]];
    return height + (nextHeight - height) * (position - step);
  };
}

/**
 * Eased progress from 0 to 1 between two frames that moves on from the first
 * frame to the last, whatever curve a theme names.
 *
 * `getForwardProgress` alone waits while a curve runs back, so something may
 * stay invisible or still long after its cue. Use this for whatever has to
 * answer a cue at once and land on its last frame, for example a card that
 * fades in as its words are said. A curve that only ever rises gives the same
 * progress in both.
 */
export function getSteadyProgress({
  easing,
  ...span
}: Readonly<{
  frame: number;
  /** The last frame at rest. */
  from: number;
  /** The frame it lands on. */
  to: number;
  easing: EasingFunction;
}>): number {
  const headway = getOrInsertCacheEntry({
    cache: HEADWAYS,
    key: easing,
    create: () => {
      return _getHeadwayFromCurve(easing);
    },
  });
  return getForwardProgress({ ...span, easing: headway });
}
