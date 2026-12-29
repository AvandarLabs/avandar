import { CONTINUITY_STAGE } from "../../continuityStage";
import { ContinuityTimeline } from "../../ContinuityTimeline/ContinuityTimeline";
import { getContinuityTokenAnchor } from "../../ContinuityToken/getContinuityTokenAnchor";
import type { MotionSettingsTheme } from "../../../motion-components/MotionSettings/MotionSettings";
import type { ApertureDwell } from "../../../motion-components/sceneTransitionStyleHelpers";
import type { ResolvedVideoSemantic } from "../../../videoTheme/videoTheme.types";
import type {
  ContinuityAnchor,
  ContinuityPlan,
} from "../../continuitySchema/continuitySchema";

type GraphicInset = ResolvedVideoSemantic["layout"]["stage"]["graphicInset"];
/** Where an aperture opens and pauses, in stage pixels. */
type ApertureSubject = {
  origin: { x: number; y: number };
  dwell: ApertureDwell;
  ring?: { radius: number; before: number };
};
type Options = {
  /** The beat the aperture opens. */
  index: number;
  plan: ContinuityPlan;
  settings: MotionSettingsTheme;
  graphicInset: GraphicInset;
};
/** Half the height of the diagram's area, however close its camera is. */
function _getLargestRadius({ top = 0, bottom = 0 }: GraphicInset): number {
  return (CONTINUITY_STAGE.height - top - bottom) / 2;
}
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
 * One diagram unit at a subject of the previous beat, where that beat's camera
 * and the theme put it as the overlap starts. Its width is the diagram's scale.
 */
function _getUnitAtSubject({
  on,
  index,
  plan,
  settings,
  graphicInset,
}: Readonly<Options & { on: { x: number; y: number } }>):
  | ContinuityAnchor
  | undefined {
  const timeline = ContinuityTimeline.getContinuityTimeline(plan.beats);
  return getContinuityTokenAnchor({
    beat: {
      ...plan.beats[index - 1],
      token: {
        label: "subject",
        appearance: "outline",
        followsCamera: true,
        anchor: { ...on, width: 1, height: 1 },
      },
    },
    beatFrame: timeline[index].start - timeline[index - 1].start,
    cameraMotion: plan.cameraMotion,
    graphicInset,
    settings,
  });
}
/**
 * The subject a beat's aperture opens on, where the previous beat's camera and
 * the theme's stage put it as the overlap starts. Its radii are scaled the way
 * the diagram is, so the opening frames the same artwork in every theme. They
 * stop at half the height of the diagram's area, so the pause leaves some of
 * the outgoing diagram in sight even around a subject seen close up. A subject
 * the camera has left opens from the nearest edge of the stage, from where the
 * opening still grows to cover all of it.
 * Undefined for a beat whose aperture opens on a stage origin.
 */
export function getApertureSubject(
  options: Readonly<Options>,
): ApertureSubject | undefined {
  const { index, plan, graphicInset } = options;
  const { focus } = plan.beats[index].transition;
  const unit =
    focus && index > 0
      ? _getUnitAtSubject({ on: focus.on, ...options })
      : undefined;
  if (!focus || !unit) {
    return undefined;
  }
  const { width: scale } = unit;
  const { from, until, ring } = focus;
  const radius = Math.min(
    focus.radius * scale,
    _getLargestRadius(graphicInset),
  );
  return {
    origin: _getNearestStagePoint(unit),
    dwell: { radius, from, until },
    ring: ring && { ...ring, radius: Math.min(ring.radius * scale, radius) },
  };
}
