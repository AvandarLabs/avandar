import { SteadyShape } from "../../../../stock/primitives/SteadyShape/SteadyShape";
import { useVideoShapeScales } from "../../../../videoTheme/useVideoShapeScales";
import {
  useVideoProps,
  useVideoTokens,
} from "../../../../videoTheme/videoThemeHelpers";
import css from "./StillDiagramEdge.module.css";
import type { ReactNode } from "react";

type Props = {
  width: number;
  height: number;
  /** Leave it out for a hairline in the text color. */
  ink?: Readonly<{ color: string; width: number }>;
};

/**
 * The edge of a `StillDiagram` card: a smooth border, or an outline in the
 * theme's box sketch.
 */
export function StillDiagramEdge({
  width,
  height,
  ink,
}: Readonly<Props>): ReactNode {
  const { color, corner, sketch, stroke } = useVideoTokens();
  const scales = useVideoShapeScales();
  const { borderWidth } = useVideoProps({ name: "FloatingLabel", props: {} });
  return sketch.box.roughness > 0 ? (
    <svg className={css.stillDiagramOutline} width={width} height={height}>
      <SteadyShape
        shape={{ kind: "rect", x: 0, y: 0, width, height }}
        profile={sketch.box}
        stroke={ink?.color ?? color.text}
        strokeWidth={ink?.width ?? stroke.default}
      />
    </svg>
  ) : (
    <div
      className={css.stillDiagramOutline}
      style={{
        border: `${ink?.width ?? borderWidth}px solid ${ink?.color ?? "currentcolor"}`,
        borderRadius: scales.corner(corner.label),
      }}
    />
  );
}
