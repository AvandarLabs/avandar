import { SteadyShape } from "../../../stock/primitives/SteadyShape/SteadyShape";
import { useVideoShapeScales } from "../../../videoTheme/useVideoShapeScales";
import {
  useVideoProps,
  useVideoTokens,
} from "../../../videoTheme/videoThemeHelpers";
import css from "./DiagramOutline.module.css";
import type { ContinuityAnchor } from "../../continuitySchema/continuitySchema";
import type { ReactNode } from "react";

type Props = {
  source: ContinuityAnchor;
  opacity: number;
  accent: string;
};
/**
 * One hand-drawn outline around a source, as wide as the spotlight would be.
 * `DiagramConnector` draws it for the bracket treatment of a still diagram. A
 * wider line in the ground color lies under it, so it stands out on the
 * interface's light panels as well as on dark ones.
 */
export function DiagramOutline({
  source,
  opacity,
  accent,
}: Readonly<Props>): ReactNode {
  const { padding } = useVideoProps({ name: "Spotlight", props: {} });
  const { strokeWidth } = useVideoProps({ name: "Annotation", props: {} });
  const { color, sketch, stroke } = useVideoTokens();
  const scales = useVideoShapeScales();
  const width = source.width + padding * 2;
  const height = source.height + padding * 2;
  const casing = strokeWidth + 2 * scales.stroke(stroke.hairline);
  return (
    <svg
      className={css.diagramOutlineRoot}
      style={{
        left: source.x - padding,
        top: source.y - padding,
        width,
        height,
        opacity,
      }}
    >
      {[
        { name: "casing", stroke: color.ground, strokeWidth: casing },
        { name: "line", stroke: accent, strokeWidth },
      ].map(({ name, ...line }) => {
        return (
          <SteadyShape
            key={name}
            shape={{ kind: "rect", x: 0, y: 0, width, height }}
            profile={sketch.annotation}
            {...line}
          />
        );
      })}
    </svg>
  );
}
