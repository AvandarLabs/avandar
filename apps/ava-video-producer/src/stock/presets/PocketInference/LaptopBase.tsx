import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

/** The widest outline that leaves the low base a filled middle. */
const MAX_LINE_WIDTH = 4;

/** The base a laptop's casing stands on. */
export function LaptopBase(): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const hairline = scales.stroke(tokens.stroke.hairline);
  return (
    <g data-device-base="laptop">
      <SteadyShape
        shape={{ kind: "path", d: "M142 504 h676 l30 8 h-736 z" }}
        profile={tokens.sketch.shape}
        fill={tokens.color.elevated}
        stroke={tokens.color.line}
        strokeWidth={Math.min(hairline, MAX_LINE_WIDTH)}
      />
    </g>
  );
}
