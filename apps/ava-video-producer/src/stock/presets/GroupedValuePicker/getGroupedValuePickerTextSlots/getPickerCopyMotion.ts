import { propEq } from "@avandar/utils";
import { createVideoMotionScalesFromTokens } from "../../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { getPickerDestinationsFromInput } from "../getPickerDestinationsFromInput";
import { BOX_HALF_STROKE } from "../GroupedValuePickerTextGeometry";
import type {
  EasingValue,
  ResolvedVideoTheme,
} from "../../../../videoTheme/videoTheme.types";
import type { PickerValueGroup } from "../getPickerGroupsFromInput";
import type { Input } from "../GroupedValuePicker.schema";

const DEPART_CUE = 56;
const DEPART_FRAMES = 14;
const CROSS_CUE = 70;
const CROSS_FRAMES = 10;
const ARRIVE_CUE = 80;
const ARRIVE_FRAMES = 12;
const BISECTION_STEPS = Array.from({ length: 28 }, (_unused, index) => {
  return index;
});

/** Outer stroke-expanded bounding box of one moving value copy at one frame. */
export type PickerCopyBox = {
  index: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
};

/** Motion waypoints for one moving value copy card. */
export type PickerCopyWaypoints = {
  index: number;
  sourceX: number;
  sourceY: number;
  stagingY: number;
  destX: number;
  destY: number;
  cardWidth: number;
  cardHeight: number;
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

function _evalRamp(
  frame: number,
  at: number,
  duration: number,
  easing: EasingValue | undefined,
): number {
  if (duration <= 0) {
    return frame >= at ? 1 : 0;
  }
  const raw = Math.min(1, Math.max(0, (frame - at) / duration));
  return _evalEasingToken(easing, raw);
}

function _getTravelEasing(theme: ResolvedVideoTheme): EasingValue | undefined {
  const { motion } = theme.semantic;
  return motion.easingProfile === "authored"
    ? motion.travel.easing
    : motion.easingProfiles[motion.easingProfile];
}

/**
 * Returns the waypoints and card dimensions for every active moving copy in
 * `getGroupedValuePickerTextSlots`.
 */
export function getPickerCopyWaypoints(
  input: Readonly<Input>,
  groups: readonly PickerValueGroup[],
): PickerCopyWaypoints[] {
  if (!input.showCalculation) {
    return [];
  }
  const isMode = input.rule === "most-frequent";
  const destinations = getPickerDestinationsFromInput({ input, groups });
  return destinations.map((destination) => {
    const observation = input.observations[destination.index];
    const isNull = observation.value === null;
    const laneRank =
      isMode && groups.length > 3
        ? [...destinations]
            .sort((first, second) => {
              return first.y - second.y || first.index - second.index;
            })
            .findIndex(propEq("index", destination.index))
        : destination.index;
    return {
      index: destination.index,
      sourceX: isNull
        ? 168 + destination.index * 144
        : 56 + destination.index * 144,
      sourceY: isNull ? 180 : 224,
      stagingY: 330 + laneRank * 36,
      destX: destination.x,
      destY: destination.y,
      cardWidth: isNull ? 20 : 134,
      cardHeight: isNull ? 18 : 34,
    };
  });
}

/**
 * Samples every active moving value copy card's outer stroke-expanded bounding
 * box at one frame without importing `src/motion`.
 */
export function getPickerCopyBoxesAtFrame(
  waypoints: readonly PickerCopyWaypoints[],
  frame: number,
  theme: ResolvedVideoTheme,
): PickerCopyBox[] {
  const { scale } = createVideoMotionScalesFromTokens(theme.semantic.motion);
  const easing = _getTravelEasing(theme);
  const departure = _evalRamp(frame, DEPART_CUE, scale(DEPART_FRAMES), easing);
  const horizontal = _evalRamp(frame, CROSS_CUE, scale(CROSS_FRAMES), easing);
  const arrival = _evalRamp(frame, ARRIVE_CUE, scale(ARRIVE_FRAMES), easing);
  return waypoints.map((item) => {
    const x = item.sourceX + (item.destX - item.sourceX) * horizontal;
    const y =
      item.sourceY +
      (item.stagingY - item.sourceY) * departure +
      (item.destY - item.stagingY) * arrival;
    return {
      index: item.index,
      left: x - 3 - BOX_HALF_STROKE,
      right: x - 3 + item.cardWidth + BOX_HALF_STROKE,
      top: y - 14 - BOX_HALF_STROKE,
      bottom: y - 14 + item.cardHeight + BOX_HALF_STROKE,
    };
  });
}

/** Returns integer frame numbers spanning `[startFrame, endFrame]`. */
export function getPickerFrameRange(
  startFrame: number,
  endFrame: number,
): number[] {
  if (endFrame < startFrame) {
    return [];
  }
  return Array.from(
    { length: endFrame - startFrame + 1 },
    (_unused, offset) => {
      return startFrame + offset;
    },
  );
}

/** Returns the final frame when departure finishes under the theme's tempo. */
export function getPickerDepartureEndFrame(theme: ResolvedVideoTheme): number {
  const { scale } = createVideoMotionScalesFromTokens(theme.semantic.motion);
  return Math.ceil(DEPART_CUE + scale(DEPART_FRAMES));
}

/** Returns the final frame when arrival finishes under the theme's tempo. */
export function getPickerArrivalEndFrame(theme: ResolvedVideoTheme): number {
  const { scale } = createVideoMotionScalesFromTokens(theme.semantic.motion);
  return Math.ceil(ARRIVE_CUE + scale(ARRIVE_FRAMES));
}
