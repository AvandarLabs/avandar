import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = { left: number; right: number; y: number };

/** The line energy would stand at if the battery were full. */
export function FullLevel({ left, right, y }: Readonly<Props>): ReactNode {
  const { alpha, color, sketch, stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g data-full-level="true" opacity={alpha.guide}>
      <SteadyShape
        shape={{ kind: "path", d: `M${left} ${y} H${right}` }}
        profile={sketch.shape}
        stroke={color.inactive}
        strokeWidth={scales.stroke(stroke.guide)}
      />
    </g>
  );
}
