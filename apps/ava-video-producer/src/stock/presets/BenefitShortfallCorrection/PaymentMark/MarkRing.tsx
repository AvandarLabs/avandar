import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ComponentProps, ReactNode } from "react";

type Props = { x: number; y: number; r: number; isMissing: boolean };

/**
 * A plain ring for a stated well, a dashed one for a unit it misses. The one
 * fits inside the other, and a unit inside both, in the heaviest lines too.
 */
export function MarkRing({ x, y, r, isMissing }: Readonly<Props>): ReactNode {
  const { color, dash, sketch, stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const line: Partial<ComponentProps<typeof SteadyShape>> = isMissing
    ? {
        strokeWidth: Math.min(scales.stroke(stroke.default), r / 4),
        strokeDasharray: dash.pending.join(" "),
      }
    : { strokeWidth: Math.min(scales.stroke(stroke.outline), r / 5) };
  return (
    <SteadyShape
      {...line}
      shape={{ kind: "circle", cx: x, cy: y, r }}
      profile={sketch.shape}
      stroke={isMissing ? color.highlight : color.inactive}
    />
  );
}
