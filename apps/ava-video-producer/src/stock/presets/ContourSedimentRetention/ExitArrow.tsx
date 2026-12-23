import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

/** Points out of the catchment, over the sediment that is leaving it. */
export function ExitArrow(): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g data-export-arrow="physical">
      <SteadyShape
        shape={{ kind: "path", d: "M728 329H774M766 322L774 329L766 336" }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.highlight}
        strokeWidth={scales.stroke(tokens.stroke.default)}
        strokeLinejoin="round"
      />
    </g>
  );
}
