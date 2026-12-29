import { linearTiming } from "@remotion/transitions";
import { getForwardProgress } from "../stock/primitives/getForwardProgress/getForwardProgress";
import { MotionSettings } from "./MotionSettings/MotionSettings";
import { SceneTransition } from "./SceneTransition";
import { getApertureOpenRadius } from "./sceneTransitionStyleHelpers";
import type { MotionSettingsTheme } from "./MotionSettings/MotionSettings";
import type {
  ApertureDwell,
  BlurSpan,
  SceneTransitionProps,
} from "./sceneTransitionStyleHelpers";
import type { TransitionTiming } from "@remotion/transitions";
/** The timing and presentation a `TransitionSeries.Transition` takes. */
type SceneTransitionSpec = {
  timing: TransitionTiming;
  presentation: {
    component: typeof SceneTransition;
    props: SceneTransitionProps;
  };
};
type Easing = (progress: number) => number;
/** What a boundary's curve is shaped by, next to what its scenes draw. */
type BoundaryOptions = {
  durationInFrames: number;
  /**
   * Never lets the scenes turn back or move past their places, whatever curve
   * a theme names. Leave it out for the curve as it is.
   */
  isForwardOnly?: boolean;
  /**
   * The part of a spatial move's time that is blurred, taken from around its
   * fastest stretch. Leave it out to blur the whole move.
   */
  blurWindow?: number;
};
/** Points of a move compared for each frame to find its fastest stretch. */
const BLUR_STEPS_PER_FRAME = 4;
/** Two stretches this close are equally fast. */
const ROUNDING = 1e-9;
/** A curve without its dips and overshoot, sampled for a number of frames. */
function _makeForwardEasing({
  easing,
  frames,
}: Readonly<{ easing: Easing; frames: number }>): Easing {
  return (progress) => {
    return getForwardProgress({
      frame: progress * frames,
      from: 0,
      to: frames,
      easing,
    });
  };
}
/**
 * The curve of an aperture that pauses: it eases to the held radius, stays,
 * then eases the rest of the way open.
 */
function _makeDwellEasing({
  easing,
  frames,
  dwell: { radius, from, until },
  openRadius,
}: Readonly<{
  easing: Easing;
  frames: number;
  dwell: ApertureDwell;
  openRadius: number;
}>): Easing {
  const held = Math.min(1, radius / openRadius);
  const arrive = _makeForwardEasing({ easing, frames: from * frames });
  const leave = _makeForwardEasing({ easing, frames: (1 - until) * frames });
  return (elapsed) => {
    if (elapsed < from) {
      return held * arrive(elapsed / from);
    }
    return elapsed <= until
      ? held
      : held + (1 - held) * leave((elapsed - until) / (1 - until));
  };
}
/**
 * The share of a move that is done at both ends of its fastest stretch, which
 * takes `blurWindow` of its time. An even move has it in the middle.
 */
function _getBlurSpan({
  easing,
  frames,
  blurWindow,
}: Readonly<{
  easing: Easing;
  frames: number;
  blurWindow: number;
}>): BlurSpan {
  const latest = 1 - blurWindow;
  const numSteps = Math.max(1, Math.ceil(frames * BLUR_STEPS_PER_FRAME));
  const stretches = Array.from({ length: numSteps + 1 }, (_, step) => {
    const start = (step / numSteps) * latest;
    const [from, until] = [easing(start), easing(start + blurWindow)];
    return { from, until, offCenter: Math.abs(start - latest / 2) };
  });
  const { from, until } = stretches.reduce((fastest, stretch) => {
    const gain = stretch.until - stretch.from - (fastest.until - fastest.from);
    const isEven = Math.abs(gain) < ROUNDING;
    return (isEven ? stretch.offCenter < fastest.offCenter : gain > 0)
      ? stretch
      : fastest;
  });
  return { from, until };
}
/** The boundary's own curve, shaped by the option its kind draws, if any. */
function _getBoundaryEasing({
  props,
  easing,
  frames,
  isForwardOnly = false,
}: Readonly<
  Pick<BoundaryOptions, "isForwardOnly"> & {
    props: SceneTransitionProps;
    easing: Easing;
    frames: number;
  }
>): Easing {
  const { kind, band, dwell, cameraMotion = true } = props;
  if (cameraMotion && kind === "aperture" && dwell) {
    return _makeDwellEasing({
      easing,
      frames,
      dwell,
      openRadius: getApertureOpenRadius(props),
    });
  }
  return isForwardOnly || (cameraMotion && kind === "wipe" && band)
    ? _makeForwardEasing({ easing, frames })
    : easing;
}
/**
 * Matching timing and presentation for TransitionSeries. Cuts need no
 * Transition element.
 */
export function makeSceneTransitionSpecFromProps({
  input: { durationInFrames, isForwardOnly, blurWindow, ...props },
  theme = MotionSettings.getClassicMotionSettingsTheme(),
}: Readonly<{
  input: SceneTransitionProps & BoundaryOptions;
  theme?: MotionSettingsTheme;
}>): SceneTransitionSpec {
  const duration = MotionSettings.getMotionDuration({
    frames: durationInFrames,
    options: props.motion,
    theme,
  });
  if (duration < 1 || props.kind === "cut") {
    throw new Error("Cuts use adjacent sequences without a Transition element");
  }
  const easing = _getBoundaryEasing({
    props,
    frames: duration,
    isForwardOnly,
    easing: MotionSettings.getMotionEasing({
      options: props.motion,
      fallback: undefined,
      theme,
    }),
  });
  return {
    timing: linearTiming({ durationInFrames: duration, easing }),
    presentation: {
      component: SceneTransition,
      props:
        blurWindow === undefined
          ? props
          : {
              ...props,
              blurSpan: _getBlurSpan({ easing, frames: duration, blurWindow }),
            },
    },
  };
}
