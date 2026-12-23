import { getApertureOpenRadius } from "../../../motion-components/getSceneTransitionStyle";
import { getForwardProgress } from "../../../stock/primitives/getForwardProgress/getForwardProgress";
import { useVideoMotion } from "../../../videoTheme/useVideoMotion";
import { useVideoShapeScales } from "../../../videoTheme/useVideoShapeScales";
import { useVideoTokens } from "../../../videoTheme/videoThemeHelpers";
import { CONTINUITY_STAGE } from "../../continuityStage";
import css from "./ContinuityHandoff.module.css";
import type { SceneTransitionProps } from "../../../motion-components/getSceneTransitionStyle";
import type { CSSProperties, ReactNode } from "react";

type Props = {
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
  const { drawOn } = useVideoMotion();
  const scales = useVideoShapeScales();
  const tokens = useVideoTokens();
  const drawn = getForwardProgress({
    frame: beatFrame,
    from: -ring.before,
    to: Math.min(0, drawOn.duration - ring.before),
    easing: drawOn.easing,
  });
  if (drawn <= 0) {
    return null;
  }
  const { width, height } = CONTINUITY_STAGE;
  const origin = props.origin ?? { x: width / 2, y: height / 2 };
  return (
    <svg
      className={css.continuityHandoffRing}
      style={_getClipStyle(outside)}
      viewBox={`0 0 ${width} ${height}`}
    >
      <circle
        cx={origin.x}
        cy={origin.y}
        r={Math.max(ring.radius, progress * getApertureOpenRadius(props))}
        fill="none"
        stroke={tokens.color.accent}
        strokeWidth={scales.stroke(tokens.stroke.emphasis)}
        pathLength={1}
        strokeDasharray={1}
        strokeDashoffset={1 - drawn}
        data-aperture-ring
      />
    </svg>
  );
}
