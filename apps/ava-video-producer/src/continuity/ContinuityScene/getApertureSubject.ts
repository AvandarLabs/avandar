import { CONTINUITY_STAGE } from "../continuityStage";
import { ContinuityTimeline } from "../ContinuityTimeline/ContinuityTimeline";
import { getContinuityTokenAnchor } from "../ContinuityToken/getContinuityTokenAnchor";
import type { ApertureDwell } from "../../motion-components/getSceneTransitionStyle";
import type { MotionSettingsTheme } from "../../motion-components/MotionSettings/MotionSettings";
import type { ResolvedVideoSemantic } from "../../videoTheme/videoTheme.types";
import type { ContinuityPlan } from "../continuitySchema/continuitySchema";

/** Where an aperture opens and pauses, in stage pixels. */
type ApertureSubject = {
  origin: { x: number; y: number };
  dwell: ApertureDwell;
  ring?: { radius: number; before: number };
};
/** The point of the stage nearest to a point that may lie outside it. */
function _getNearestStagePoint({
  x,
  y,
}: Readonly<ApertureSubject["origin"]>): ApertureSubject["origin"] {
  return {
    x: Math.max(0, Math.min(CONTINUITY_STAGE.width, x)),
    y: Math.max(0, Math.min(CONTINUITY_STAGE.height, y)),
  };
}
/**
 * The subject a beat's aperture opens on, where the previous beat's camera and
 * the theme's stage put it as the overlap starts. Its radii are scaled the way
 * the diagram is, so the opening frames the same artwork in every theme. A
 * subject the camera has left opens from the nearest edge of the stage, from
 * where the opening still grows to cover all of it.
 * Undefined for a beat whose aperture opens on a stage origin.
 */
export function getApertureSubject({
  index,
  plan,
  settings,
  graphicInset,
}: Readonly<{
  /** The beat the aperture opens. */
  index: number;
  plan: ContinuityPlan;
  settings: MotionSettingsTheme;
  graphicInset: ResolvedVideoSemantic["layout"]["stage"]["graphicInset"];
}>): ApertureSubject | undefined {
  const { focus } = plan.beats[index].transition;
  const previous = plan.beats[index - 1];
  if (!focus || !previous) {
    return undefined;
  }
  const timeline = ContinuityTimeline.getContinuityTimeline(plan.beats);
  // One diagram unit at the subject, so its width is the diagram's scale.
  const unit = getContinuityTokenAnchor({
    beat: {
      ...previous,
      token: {
        label: "subject",
        appearance: "outline",
        followsCamera: true,
        anchor: { ...focus.on, width: 1, height: 1 },
      },
    },
    beatFrame: timeline[index].start - timeline[index - 1].start,
    cameraMotion: plan.cameraMotion,
    graphicInset,
    settings,
  });
  if (!unit) {
    return undefined;
  }
  const { width: scale } = unit;
  const { radius, from, until, ring } = focus;
  return {
    origin: _getNearestStagePoint(unit),
    dwell: { radius: radius * scale, from, until },
    ring: ring && { ...ring, radius: ring.radius * scale },
  };
}
