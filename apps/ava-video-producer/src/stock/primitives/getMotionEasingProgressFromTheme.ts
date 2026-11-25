import { createVideoMotionScalesFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import type {
  EasingValue,
  ResolvedVideoTheme,
} from "../../videoTheme/videoTheme.types";

type MotionEasingKind = "reveal" | "travel" | "entrance";

type MotionRampProgressOptions = {
  theme: ResolvedVideoTheme;
  kind: MotionEasingKind;
  frame: number;
  startFrame: number;
  authoredFrames: number;
};

type MotionRampEndFrameOptions = {
  theme: ResolvedVideoTheme;
  startFrame: number;
  authoredFrames: number;
};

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

function _getEffectiveEasingToken(
  theme: ResolvedVideoTheme,
  kind: MotionEasingKind,
): EasingValue | undefined {
  const { motion } = theme.semantic;
  return motion.easingProfile === "authored"
    ? motion[kind].easing
    : motion.easingProfiles[motion.easingProfile];
}

/**
 * Evaluates a clamped `[0, 1]` theme motion ramp at `frame` without importing
 * renderer motion hooks, applying tempo scaling and `easingProfile` selection.
 */
export function getMotionEasingProgressFromTheme(
  options: Readonly<MotionRampProgressOptions>,
): number {
  const { theme, kind, frame, startFrame, authoredFrames } = options;
  const { scale } = createVideoMotionScalesFromTokens(theme.semantic.motion);
  const duration = scale(authoredFrames);
  if (duration <= 0) {
    return frame >= startFrame ? 1 : 0;
  }
  const rawProgress = Math.min(1, Math.max(0, (frame - startFrame) / duration));
  return _evalEasingToken(_getEffectiveEasingToken(theme, kind), rawProgress);
}

/** Returns the integer frame when a tempo-scaled motion ramp finishes. */
export function getMotionRampEndFrameFromTheme(
  options: Readonly<MotionRampEndFrameOptions>,
): number {
  const { theme, startFrame, authoredFrames } = options;
  const { scale } = createVideoMotionScalesFromTokens(theme.semantic.motion);
  return Math.ceil(startFrame + scale(authoredFrames));
}
