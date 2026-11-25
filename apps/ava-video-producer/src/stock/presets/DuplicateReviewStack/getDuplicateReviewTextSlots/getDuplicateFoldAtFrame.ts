import { createVideoMotionScalesFromTokens } from "../../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import type {
  EasingValue,
  ResolvedVideoTheme,
} from "../../../../videoTheme/videoTheme.types";

const FOLD_CUE = 70;
const FOLD_FRAMES = 30;
const BISECTION_STEPS = Array.from({ length: 28 }, (_unused, index) => {
  return index;
});

function _evalCubic(first: number, second: number, progress: number): number {
  const linear = 3 * first;
  const quadratic = 3 * (second - first) - linear;
  const cubic = 1 - linear - quadratic;
  return ((cubic * progress + quadratic) * progress + linear) * progress;
}

function _solveBezierProgress(x1: number, x2: number, target: number): number {
  const [low, high] = BISECTION_STEPS.reduce<[number, number]>(
    ([currentLow, currentHigh]) => {
      const mid = (currentLow + currentHigh) / 2;
      return _evalCubic(x1, x2, mid) < target
        ? [mid, currentHigh]
        : [currentLow, mid];
    },
    [0, 1],
  );
  return (low + high) / 2;
}

function _evalEasingToken(
  easing: EasingValue | undefined,
  progress: number,
): number {
  if (progress <= 0) {
    return 0;
  }
  if (progress >= 1 || easing === undefined) {
    return 1;
  }
  if ("powerInOut" in easing) {
    const exponent = easing.powerInOut;
    return progress < 0.5
      ? 2 ** (exponent - 1) * progress ** exponent
      : 1 - (-2 * progress + 2) ** exponent / 2;
  }
  const [x1, y1, x2, y2] = easing;
  return _evalCubic(y1, y2, _solveBezierProgress(x1, x2, progress));
}

/** Pure numeric blend matching `Motion.mix` without importing `src/motion`. */
export function blendLinear(t: number, from: number, to: number): number {
  return from + (to - from) * t;
}

/**
 * Pure renderer-free fold progress matching `DuplicateTiming.getFoldFromFrame`
 * for layout contracts inside `src/stock`.
 */
export function getDuplicateFoldAtFrame(
  frame: number,
  theme: ResolvedVideoTheme,
): number {
  const motion = theme.semantic.motion;
  const { scale } = createVideoMotionScalesFromTokens(motion);
  const duration = scale(FOLD_FRAMES);
  if (duration === 0) {
    return 1;
  }
  const rawProgress = Math.min(1, Math.max(0, (frame - FOLD_CUE) / duration));
  const easing =
    motion.easingProfile === "authored"
      ? motion.entrance.easing
      : motion.easingProfiles[motion.easingProfile];
  return _evalEasingToken(easing, rawProgress);
}
