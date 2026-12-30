import { makeVideoMotionScalesFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionScalesFromTokens";
import type {
  EasingValue,
  ResolvedVideoTheme,
} from "../../videoTheme/videoTheme.types";

type MotionEasingKind = "reveal" | "travel" | "entrance" | "exit";

type MotionRampProgressOptions = {
  theme: ResolvedVideoTheme;
  kind: MotionEasingKind;
  frame: number;
  startFrame: number;
  authoredFrames: number;
};

const BISECTION_STEPS = Array.from({ length: 28 }, (_unused, index) => {
  return index;
});

function _evalCubic({
  first,
  second,
  progress,
}: Readonly<{ first: number; second: number; progress: number }>): number {
  const linear = 3 * first;
  const quadratic = 3 * (second - first) - linear;
  const cubic = 1 - linear - quadratic;
  return ((cubic * progress + quadratic) * progress + linear) * progress;
}

function _solveBezierProgress({
  x1,
  x2,
  target,
}: Readonly<{ x1: number; x2: number; target: number }>): number {
  const [low, high] = BISECTION_STEPS.reduce<[number, number]>(
    ([currentLow, currentHigh]) => {
      const mid = (currentLow + currentHigh) / 2;
      return _evalCubic({ first: x1, second: x2, progress: mid }) < target
        ? [mid, currentHigh]
        : [currentLow, mid];
    },
    [0, 1],
  );
  return (low + high) / 2;
}

function _evalEasingToken({
  easing,
  progress,
}: Readonly<{ easing: EasingValue | undefined; progress: number }>): number {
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
  return _evalCubic({
    first: y1,
    second: y2,
    progress: _solveBezierProgress({ x1, x2, target: progress }),
  });
}

function _getEffectiveEasingToken({
  theme,
  kind,
}: Readonly<{ theme: ResolvedVideoTheme; kind: MotionEasingKind }>):
  | EasingValue
  | undefined {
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
  const { scale } = makeVideoMotionScalesFromTokens(theme.semantic.motion);
  const duration = scale(authoredFrames);
  if (duration <= 0) {
    return 1;
  }
  const rawProgress = Math.min(1, Math.max(0, (frame - startFrame) / duration));
  return _evalEasingToken({
    easing: _getEffectiveEasingToken({ theme, kind }),
    progress: rawProgress,
  });
}

/** Returns the integer frame when a tempo-scaled motion ramp finishes. */
export function getMotionRampEndFrameFromTheme(
  options: Readonly<{
    theme: ResolvedVideoTheme;
    startFrame: number;
    authoredFrames: number;
  }>,
): number {
  const { theme, startFrame, authoredFrames } = options;
  const { scale } = makeVideoMotionScalesFromTokens(theme.semantic.motion);
  return Math.ceil(startFrame + scale(authoredFrames));
}
