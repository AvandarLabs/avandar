import { createVideoMotionScalesFromTokens } from "../../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import {
  BOX_HALF_STROKE,
  ROW_RESULT_HEIGHT,
  ROW_WIDTH,
  type JoinRowPose,
} from "../KeyedRowZipperTextGeometry";
import type {
  EasingValue,
  ResolvedVideoTheme,
} from "../../../../videoTheme/videoTheme.types";

const ZIP_CUE = 42;
const ZIP_FRAMES = 66;
const BISECTION_STEPS = Array.from({ length: 28 }, (_unused, index) => {
  return index;
});

/** Outer stroke-expanded bounding box of one moving join row at one frame. */
export type JoinRowBox = {
  left: number;
  right: number;
  top: number;
  bottom: number;
};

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

function _getJoinProgressAtFrame(
  frame: number,
  theme: ResolvedVideoTheme,
): number {
  const { motion } = theme.semantic;
  const { scale } = createVideoMotionScalesFromTokens(motion);
  const duration = scale(ZIP_FRAMES);
  if (duration <= 0) {
    return frame >= ZIP_CUE ? 1 : 0;
  }
  const raw = Math.min(1, Math.max(0, (frame - ZIP_CUE) / duration));
  const easing =
    motion.easingProfile === "authored"
      ? motion.travel.easing
      : motion.easingProfiles[motion.easingProfile];
  return _evalEasingToken(easing, raw);
}

/** Returns the final frame where zipper travel finishes under theme tempo. */
export function getJoinZipEndFrame(theme: ResolvedVideoTheme): number {
  const { scale } = createVideoMotionScalesFromTokens(theme.semantic.motion);
  return Math.ceil(ZIP_CUE + scale(ZIP_FRAMES));
}

/** Returns the outer stroke-expanded bounding box of one row at `frame`. */
export function getJoinRowBoxAtFrame(
  pose: Readonly<JoinRowPose>,
  frame: number,
  theme: ResolvedVideoTheme,
): JoinRowBox {
  const progress = _getJoinProgressAtFrame(frame, theme);
  const x = pose.sourceX + (pose.targetX - pose.sourceX) * progress;
  const y = pose.sourceY + (pose.targetY - pose.sourceY) * progress;
  const height =
    ROW_RESULT_HEIGHT + (pose.targetHeight - ROW_RESULT_HEIGHT) * progress;
  return {
    left: x - BOX_HALF_STROKE,
    right: x + ROW_WIDTH + BOX_HALF_STROKE,
    top: y - BOX_HALF_STROKE,
    bottom: y + height + BOX_HALF_STROKE,
  };
}
