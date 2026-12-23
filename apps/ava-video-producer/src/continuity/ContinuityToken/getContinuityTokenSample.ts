import { MotionSettings } from "../../motion-components/MotionSettings/MotionSettings";
import { getContinuityTokenBeat } from "./getContinuityTokenBeat";
import { getContinuityTokenStyle } from "./getContinuityTokenStyle";
import type { useVideoMotion } from "../../videoTheme/useVideoMotion";
import type { useVideoShapeScales } from "../../videoTheme/useVideoShapeScales";
import type { ResolvedVideoComponents } from "../../videoTheme/videoTheme.types";
import type { useVideoTokens } from "../../videoTheme/videoThemeHelpers";
import type { ContinuityPlan } from "../continuitySchema/continuitySchema";
import type { SampledContinuityToken } from "./ContinuityToken.types";

type Options = {
  plan: ContinuityPlan;
  frame: number;
  motion: ReturnType<typeof useVideoMotion>;
  scales: ReturnType<typeof useVideoShapeScales>;
  tokens: ReturnType<typeof useVideoTokens>;
  sharedObject: ResolvedVideoComponents["SharedObject"];
  settings: ReturnType<typeof MotionSettings.useMotionSettingsTheme>;
};
type Token = NonNullable<ContinuityPlan["beats"][number]["token"]>;
/**
 * The bounds a token travels between, for the plan's camera setting. A token
 * the previous beat does not share rests on its own bounds.
 */
function _getTokenTravel({
  token,
  previous,
  cameraMotion,
}: Readonly<{ token: Token; previous?: Token; cameraMotion: boolean }>): Pick<
  SampledContinuityToken,
  "source" | "destination"
> {
  const getAnchor = ({ anchor, stillAnchor }: Readonly<Token>) => {
    return cameraMotion ? anchor : (stillAnchor ?? anchor);
  };
  const destination = getAnchor(token);
  return {
    source: previous?.label === token.label ? getAnchor(previous) : destination,
    destination,
  };
}
/**
 * The label's own opacity. An outline drops its label as it lands, and an
 * authored cutoff removes it by a fixed beat frame.
 */
function _getLabelOpacity({
  token,
  progress,
  beatFrame,
}: Readonly<{ token: Token; progress: number; beatFrame: number }>): number {
  const { appearance, labelFadeOutBy } = token;
  const opacity = appearance === "outline" ? 1 - progress : 1;
  if (labelFadeOutBy === undefined) {
    return opacity;
  }
  return beatFrame >= labelFadeOutBy
    ? 0
    : opacity * (1 - beatFrame / labelFadeOutBy);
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
  const { start: at, end } = timing[index];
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
      token,
      previous: plan.beats[index - 1]?.token,
      cameraMotion: plan.cameraMotion,
    }),
    at,
    labelOpacity: _getLabelOpacity({ token, progress, beatFrame: frame - at }),
    style: getContinuityTokenStyle({
      frame,
      token,
      at,
      landedAt: timing[index - 1]?.end ?? at,
      departsAt: timing[index + 1]?.start ?? end,
      ...theme,
    }),
  };
}
