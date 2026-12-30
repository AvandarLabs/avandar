import { getOrInsertCacheEntry } from "../../caching/getOrInsertCacheEntry";

type EasingFunction = (progress: number) => number;

/** Every frame lands on the same few theme curves, so each is searched once. */
const LANDINGS = new WeakMap<EasingFunction, EasingFunction>();

/** Steps a curve is searched in for its first arrival. */
const NUM_STEPS = 256;
/** Times the step that holds the arrival is cut in half to pin it down. */
const NUM_HALVINGS = 40;

/** The first point of a curve, from 0 to 1, that reaches its target. */
function _getArrivalFromCurve(easing: EasingFunction): number {
  const firstStep = Array.from({ length: NUM_STEPS }, (_, index) => {
    return (index + 1) / NUM_STEPS;
  }).find((progress) => {
    return progress === 1 || easing(progress) >= 1;
  })!;
  if (firstStep === 1) {
    return 1;
  }
  return Array.from({ length: NUM_HALVINGS }).reduce<{
    before: number;
    after: number;
  }>(
    ({ before, after }) => {
      const middle = (before + after) / 2;
      return easing(middle) >= 1
        ? { before, after: middle }
        : { before: middle, after };
    },
    { before: firstStep - 1 / NUM_STEPS, after: firstStep },
  ).after;
}

/**
 * A theme's curve up to its first arrival, spread over the whole move.
 *
 * A curve that passes its target arrives long before the last frame of its
 * move, while whatever answers the arrival still waits for its own cue. With
 * this easing every curve arrives on the last frame. A curve that only
 * arrives at its end is unchanged. Pass the result to `getForwardProgress`
 * for anything that lands, docks or closes, for example a page that a tray
 * catches or a route that opens a gate.
 */
export function getLandingEasingFromCurve(
  easing: EasingFunction,
): EasingFunction {
  return getOrInsertCacheEntry({
    cache: LANDINGS,
    key: easing,
    create: () => {
      const arrival = _getArrivalFromCurve(easing);
      return (progress: number) => {
        return easing(progress * arrival);
      };
    },
  });
}
