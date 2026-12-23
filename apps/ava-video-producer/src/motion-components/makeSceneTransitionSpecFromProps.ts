import { linearTiming } from "@remotion/transitions";
import { getForwardProgress } from "../stock/primitives/getForwardProgress/getForwardProgress";
import { getApertureOpenRadius } from "./getSceneTransitionStyle";
import { MotionSettings } from "./MotionSettings/MotionSettings";
import { SceneTransition } from "./SceneTransition";
import type {
  ApertureDwell,
  SceneTransitionProps,
} from "./getSceneTransitionStyle";
import type { MotionSettingsTheme } from "./MotionSettings/MotionSettings";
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
/** The boundary's own curve, shaped by the option its kind draws, if any. */
function _getBoundaryEasing({
  props,
  easing,
  frames,
}: Readonly<{
  props: SceneTransitionProps;
  easing: Easing;
  frames: number;
}>): Easing {
  const { kind, band, dwell, cameraMotion = true } = props;
  if (cameraMotion && kind === "aperture" && dwell) {
    return _makeDwellEasing({
      easing,
      frames,
      dwell,
      openRadius: getApertureOpenRadius(props),
    });
  }
  return cameraMotion && kind === "wipe" && band
    ? _makeForwardEasing({ easing, frames })
    : easing;
}
/**
 * Matching timing and presentation for TransitionSeries. Cuts need no
 * Transition element.
 */
export function makeSceneTransitionSpecFromProps({
  input: { durationInFrames, ...props },
  theme = MotionSettings.getClassicMotionSettingsTheme(),
}: Readonly<{
  input: SceneTransitionProps & {
    durationInFrames: number;
  };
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
  return {
    timing: linearTiming({
      durationInFrames: duration,
      easing: _getBoundaryEasing({
        props,
        frames: duration,
        easing: MotionSettings.getMotionEasing({
          options: props.motion,
          fallback: undefined,
          theme,
        }),
      }),
    }),
    presentation: { component: SceneTransition, props },
  };
}
