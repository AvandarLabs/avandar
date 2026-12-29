import { makeSceneTransitionSpecFromProps } from "../../motion-components/makeSceneTransitionSpecFromProps";
import { ContinuityTimeline } from "../ContinuityTimeline/ContinuityTimeline";
import { getContinuityTokenAnchor } from "../ContinuityToken/getContinuityTokenAnchor";
import { getApertureSubject } from "./getApertureSubject/getApertureSubject";
import type { ResolvedVideoSemantic } from "../../videoTheme/videoTheme.types";
import type {
  ContinuityAnchor,
  ContinuityBeat,
  ContinuityPlan,
} from "../continuitySchema/continuitySchema";
import type { useContinuityScene } from "./useContinuityScene";

type Options = Pick<
  ReturnType<typeof useContinuityScene>,
  "settings" | "morph" | "aperture"
> & {
  beat: ContinuityBeat;
  index: number;
  plan: ContinuityPlan;
  graphicInset: ResolvedVideoSemantic["layout"]["stage"]["graphicInset"];
};
/** Where the previous beat's object sits as this beat starts to cover it. */
function _getOutgoingAnchor({
  index,
  plan,
  settings,
  graphicInset,
}: Readonly<Pick<Options, "index" | "plan" | "settings" | "graphicInset">>):
  | ContinuityAnchor
  | undefined {
  const timeline = ContinuityTimeline.getContinuityTimeline(plan.beats);
  return index === 0
    ? undefined
    : getContinuityTokenAnchor({
        beat: plan.beats[index - 1],
        beatFrame: timeline[index].start - timeline[index - 1].start,
        cameraMotion: plan.cameraMotion,
        graphicInset,
        settings,
      });
}
/**
 * Whether the boundary must never turn back. Diagrams that slide or dissolve
 * under a title that stands still would leave a gap beside them or flicker.
 */
function _isForwardOnly({
  scope,
  kind,
}: ContinuityBeat["transition"]): boolean {
  return scope === "body" && (kind === "spatial" || kind === "dissolve");
}
/** Map an authored beat and theme to the Remotion transition contract. */
export function getContinuityBeatTransition({
  beat,
  index,
  plan,
  settings,
  morph,
  aperture,
  graphicInset,
}: Readonly<Options>): ReturnType<typeof makeSceneTransitionSpecFromProps> {
  const subject = getApertureSubject({ index, plan, settings, graphicInset });
  return makeSceneTransitionSpecFromProps({
    input: {
      durationInFrames: beat.transition.frames,
      isForwardOnly: _isForwardOnly(beat.transition),
      blurWindow: beat.transition.blurWindow,
      kind: beat.transition.kind,
      motion: beat.transition.motion,
      origin: subject?.origin ?? beat.transition.origin,
      band: beat.transition.band,
      dwell: subject?.dwell,
      anchor:
        beat.transition.opensOn ??
        _getOutgoingAnchor({ index, plan, settings, graphicInset }),
      cameraMotion: plan.cameraMotion,
      motionBlur: plan.motionBlur,
      morphRadius: morph.startRadius,
      apertureOverscan: aperture.overscan,
    },
    theme: settings,
  });
}
