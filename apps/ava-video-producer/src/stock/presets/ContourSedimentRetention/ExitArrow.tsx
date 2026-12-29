import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useSedimentStrokes } from "./useSedimentStrokes";
import type { ReactNode } from "react";

/** Points out of the catchment, over the sediment that is leaving it. */
export function ExitArrow(): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const strokes = useSedimentStrokes();
  return (
    <g data-export-arrow="physical">
      <SteadyShape
        shape={{ kind: "path", d: "M728 322H774M766 315L774 322L766 329" }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.highlight}
        strokeWidth={strokes.arrow}
        strokeLinejoin="round"
      />
    </g>
  );
}
