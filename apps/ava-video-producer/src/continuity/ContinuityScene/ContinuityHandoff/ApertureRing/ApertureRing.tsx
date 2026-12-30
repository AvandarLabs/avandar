import { getApertureOpenRadius } from "../../../../motion-components/sceneTransitionStyleHelpers";
import { getForwardProgress } from "../../../../stock/primitives/getForwardProgress/getForwardProgress";
import { SketchedShape } from "../../../../stock/primitives/SketchedShape";
import { useVideoMotion } from "../../../../videoTheme/useVideoMotion";
import { useVideoShapeScales } from "../../../../videoTheme/useVideoShapeScales";
import { useVideoTokens } from "../../../../videoTheme/videoThemeHelpers";
import { CONTINUITY_STAGE } from "../../../continuityStage";
import css from "./ApertureRing.module.css";
import type { SceneTransitionProps } from "../../../../motion-components/sceneTransitionStyleHelpers";
import type { ResolvedSketchProfile } from "../../../../videoTheme/videoTheme.types";
import type { CSSProperties, ReactNode } from "react";

/** The ring's path length, so that a dash offset is a share of it. */
const RING_LENGTH = 1;

type Props = {
  /** Its radius in stage pixels, and the frames it is drawn in. */
  ring: { radius: number; before: number };
  /** The aperture the ring surrounds. */
  props: SceneTransitionProps;
  /** The aperture's eased progress. */
  progress: number;
  /** The incoming beat's frame, negative before its overlap starts. */
  beatFrame: number;
  /** The space above and below the diagrams that the ring must not cross. */
  outside?: { top?: number; bottom?: number };
};
/** The clip that keeps the ring among the diagrams, if it has to. */
function _getClipStyle(outside: Props["outside"]): CSSProperties | undefined {
  return (
    outside && {
      clipPath: `inset(${outside.top ?? 0}px 0 ${outside.bottom ?? 0}px)`,
    }
  );
}
/**
 * The theme's sketch for a ring that has grown. A sketched circle strays by a
 * share of its radius, so this keeps the wobble the ring was drawn with, and
 * the line on the opening's rim.
 */
function _getRimProfile({
  profile,
  growth,
}: Readonly<{
  profile: ResolvedSketchProfile;
  growth: number;
}>): ResolvedSketchProfile {
  return { ...profile, roughness: profile.roughness / growth };
}
/** How much of the ring is drawn: all of it by the overlap's first frame. */
function _getDrawnShare({
  ring,
  beatFrame,
  drawOn,
}: Readonly<
  Pick<Props, "ring" | "beatFrame"> &
    Pick<ReturnType<typeof useVideoMotion>, "drawOn">
>): number {
  return getForwardProgress({
    frame: beatFrame,
    from: -ring.before,
    to: Math.min(0, drawOn.duration - ring.before),
    easing: drawOn.easing,
  });
}
/**
 * The accent ring that marks an aperture's subject, whole by the frame the
 * overlap starts. The opening then grows inside it and carries it outward.
 */
export function ApertureRing({
  ring,
  props,
  progress,
  beatFrame,
  outside,
}: Readonly<Props>): ReactNode {
  const scales = useVideoShapeScales();
  const tokens = useVideoTokens();
  const { drawOn } = useVideoMotion();
  const drawn = _getDrawnShare({ ring, beatFrame, drawOn });
  if (drawn <= 0) {
    return null;
  }
  const { width, height } = CONTINUITY_STAGE;
  const origin = props.origin ?? { x: width / 2, y: height / 2 };
  const radius = Math.max(ring.radius, progress * getApertureOpenRadius(props));
  return (
    <svg
      className={css.apertureRing}
      style={_getClipStyle(outside)}
      viewBox={`0 0 ${width} ${height}`}
      data-aperture-ring
    >
      <SketchedShape
        shape={{
          kind: "circle",
          cx: origin.x,
          cy: origin.y,
          r: radius,
        }}
        profile={_getRimProfile({
          profile: tokens.sketch.shape,
          growth: radius / ring.radius,
        })}
        fill="none"
        stroke={tokens.color.accent}
        strokeWidth={scales.stroke(tokens.stroke.emphasis)}
        pathLength={RING_LENGTH}
        strokeDasharray={RING_LENGTH}
        strokeDashoffset={RING_LENGTH - drawn}
      />
    </svg>
  );
}
