import { getSteadyProgress } from "../../../../primitives/getSteadyProgress/getSteadyProgress";
import { LANDING_STEP } from "../../gridCues.constants";
import { SEAT_PUSH } from "../../gridPlaces.constants";

/** How far a token still has to go, by the frames left to its landing. */
export type Approach = (framesLeft: number) => number;

/** The slowest a token goes, so the one behind it keeps its distance. */
const LEAST_SPEED = SEAT_PUSH / LANDING_STEP;
/** The least share of the way that is even. The theme's curve has the rest. */
const LEAST_EVEN = 0.5;

/**
 * The one approach that all tokens of a frame share. A token that lands one
 * step later is always a token's width behind on the same way, so tokens come
 * in one after the other. A theme's curve shapes the approach, but it can not
 * make a token stand, where the next one would run into it.
 */
export function makeApproach({
  length,
  numFrames,
  easing,
}: Readonly<{
  /** The way of the token that has to hurry most. */
  length: number;
  /** The frames it has for that. */
  numFrames: number;
  easing: (progress: number) => number;
}>): Approach {
  const even = Math.min(
    1,
    Math.max(LEAST_EVEN, (LEAST_SPEED * numFrames) / length),
  );
  const steps = Math.ceil(numFrames);
  const left = Array.from({ length: steps + 1 }, (_, step) => {
    const eased = getSteadyProgress({
      frame: steps - step,
      from: 0,
      to: steps,
      easing,
    });
    return length * (even * (step / steps) + (1 - even) * (1 - eased));
  });
  const speed = Math.max(LEAST_SPEED, (even * length) / numFrames);
  return (framesLeft) => {
    if (framesLeft >= numFrames) {
      return length + (framesLeft - numFrames) * speed;
    }
    const at = (Math.max(0, framesLeft) / numFrames) * steps;
    const step = Math.min(steps - 1, Math.floor(at));
    return left[step] + (left[step + 1] - left[step]) * (at - step);
  };
}
