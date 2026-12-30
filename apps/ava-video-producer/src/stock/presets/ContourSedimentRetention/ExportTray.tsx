import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HILL } from "./sedimentScene/sedimentScene.constants";
import { useSedimentStrokes } from "./useSedimentStrokes";
import type { ReactNode } from "react";

const { y: groundY } = HILL.toe;

/**
 * A tray on the flat ground past the exit, open toward the slope: it has no
 * wall where the sediment runs in. The sediment lies in front of its back
 * wall and takes the same way whether the tray is there or not.
 */
export function ExportTray(): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const strokes = useSedimentStrokes();
  return (
    <g data-export-tray="physical">
      <SteadyShape
        shape={{
          kind: "path",
          d: `M764 344H906V${groundY}H764`,
        }}
        profile={tokens.sketch.shape}
        fill={tokens.color.elevated}
        stroke={tokens.color.inactive}
        strokeWidth={strokes.tray}
        strokeLinejoin="round"
      />
    </g>
  );
}
