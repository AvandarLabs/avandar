import { getProgressFromCue } from "../../primitives/getProgressFromCue";

type EasingFunction = (progress: number) => number;

/**
 * The share of an even pace that is part of every step, so that even the last
 * one is seen, whatever curve a theme names.
 */
const EVEN_SHARE = 0.2;
/** The last frames of the move, on which the case only slows down. */
const BRAKING_FRAMES = 16;
/** The most a braking step keeps of the one before it. */
const BRAKING = 0.92;

/** How far each frame of the move goes, in shares that add up to about 1. */
function _getSteps({
  cue,
  to,
  easing,
}: Readonly<{ cue: number; to: number; easing: EasingFunction }>): number[] {
  const numSteps = to - cue + 1;
  const least = EVEN_SHARE / numSteps;
  return Array.from({ length: numSteps }).reduce<number[]>(
    (steps, _, index) => {
      const frame = cue + index;
      const eased =
        getProgressFromCue({ frame, cue, to, easing }) -
        getProgressFromCue({ frame: frame - 1, cue, to, easing });
      const step = (1 - EVEN_SHARE) * eased + least;
      const isBraking = index >= numSteps - BRAKING_FRAMES;
      return [
        ...steps,
        isBraking
          ? Math.max(least / 2, Math.min(step, BRAKING * steps[index - 1]))
          : step,
      ];
    },
    [],
  );
}

/**
 * Progress of a move that has to touch something on its last frame and not
 * before: 0 up to its cue, then along the theme's curve, and from there on in
 * ever smaller steps, the last one still large enough to be seen.
 */
export function getDockingProgress({
  frame,
  ...move
}: Readonly<{
  frame: number;
  cue: number;
  /** The frame of contact. */
  to: number;
  easing: EasingFunction;
}>): number {
  if (frame < move.cue) {
    return 0;
  }
  if (frame >= move.to) {
    return 1;
  }
  const steps = _getSteps(move);
  const getSum = (values: readonly number[]): number => {
    return values.reduce((sum, value) => {
      return sum + value;
    }, 0);
  };
  const passed = frame - move.cue + 1;
  const whole = Math.floor(passed);
  const travelled =
    getSum(steps.slice(0, whole)) + (passed - whole) * steps[whole];
  return travelled / getSum(steps);
}
