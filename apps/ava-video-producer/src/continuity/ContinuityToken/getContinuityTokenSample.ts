import { MotionSettings } from "../../motion-components/MotionSettings/MotionSettings";
import { getContinuityTokenAnchor } from "./getContinuityTokenAnchor";
import { getContinuityTokenBeat } from "./getContinuityTokenBeat";
import { getContinuityTokenStints } from "./getContinuityTokenStints";
import { getContinuityTokenStyle } from "./getContinuityTokenStyle";
import type { useVideoMotion } from "../../videoTheme/useVideoMotion";
import type { useVideoShapeScales } from "../../videoTheme/useVideoShapeScales";
import type { ResolvedVideoComponents } from "../../videoTheme/videoTheme.types";
import type { useVideoTokens } from "../../videoTheme/videoThemeHelpers";
import type { ContinuityPlan } from "../continuitySchema/continuitySchema";
import type { SampledContinuityToken } from "./ContinuityToken.types";
import type { ContinuityTokenStint } from "./getContinuityTokenStints";

type Options = {
  plan: ContinuityPlan;
  frame: number;
  motion: ReturnType<typeof useVideoMotion>;
  scales: ReturnType<typeof useVideoShapeScales>;
  tokens: ReturnType<typeof useVideoTokens>;
  sharedObject: ResolvedVideoComponents["SharedObject"];
  settings: ReturnType<typeof MotionSettings.useMotionSettingsTheme>;
};
type Theme = Pick<Options, "motion" | "settings" | "tokens">;
type SampledBeat = Pick<Options, "plan" | "frame"> &
  Pick<ReturnType<typeof getContinuityTokenBeat>, "timing" | "index"> & {
    theme: Theme;
  };
/**
 * The bounds an object travels between. It leaves the previous beat from where
 * that beat's camera held it as the overlap started, and an object that beat
 * does not share rests on its own bounds.
 */
function _getTokenTravel({
  plan,
  frame,
  timing,
  index,
  theme: { settings, tokens },
}: Readonly<SampledBeat>): Pick<
  SampledContinuityToken,
  "source" | "destination"
> {
  const beat = plan.beats[index];
  const previous = plan.beats[index - 1];
  const at = timing[index].start;
  const view = {
    settings,
    cameraMotion: plan.cameraMotion,
    graphicInset: tokens.layout.stage.graphicInset,
  };
  const destination = getContinuityTokenAnchor({
    ...view,
    beat,
    beatFrame: frame - at,
  })!;
  const isCarried = previous?.token?.label === beat.token?.label;
  return {
    source: isCarried
      ? getContinuityTokenAnchor({
          ...view,
          beat: previous,
          beatFrame: at - timing[index - 1].start,
        })!
      : destination,
    destination,
  };
}
/**
 * The label's own opacity. An outline drops its label as it lands. An authored
 * cutoff ends a departure on its frame, shortened to fit the beat.
 */
function _getLabelOpacity({
  frame,
  stints,
  progress,
  motion,
}: Readonly<
  Pick<Options, "frame" | "motion"> & {
    stints: readonly ContinuityTokenStint[];
    progress: number;
  }
>): number {
  const isOutline = stints.at(-1)?.token.appearance === "outline";
  return stints.reduce(
    (opacity, { at, labelClearAt }) => {
      if (labelClearAt === undefined) {
        return opacity;
      }
      if (frame >= labelClearAt) {
        return 0;
      }
      const duration = Math.min(motion.depart.duration, labelClearAt - at);
      const departed = motion.ramp(
        frame,
        labelClearAt - duration,
        duration,
        motion.depart.easing,
      );
      return opacity * (1 - departed);
    },
    isOutline ? 1 - progress : 1,
  );
}
/** Sample shared-object anchors, transition progress and themed visibility. */
export function getContinuityTokenSample({
  plan,
  frame,
  settings,
  ...theme
}: Readonly<Options>): SampledContinuityToken | null {
  const { beat, timing, index } = getContinuityTokenBeat({ plan, frame });
  const { token, transition } = beat;
  if (!token) {
    return null;
  }
  const at = timing[index].start;
  const { motion, tokens } = theme;
  const stints = getContinuityTokenStints({ plan, timing, index });
  const progress = MotionSettings.getMotionProgress({
    frame,
    at,
    duration: Math.max(1, transition.frames),
    options: transition.motion,
    fallback: undefined,
    theme: settings,
  });
  return {
    beat,
    token,
    ..._getTokenTravel({
      plan,
      frame,
      timing,
      index,
      theme: { settings, motion, tokens },
    }),
    at,
    labelOpacity: _getLabelOpacity({ frame, stints, progress, motion }),
    style: getContinuityTokenStyle({ frame, stints, ...theme }),
  };
}
