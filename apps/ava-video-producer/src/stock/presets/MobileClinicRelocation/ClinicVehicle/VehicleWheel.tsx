import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useClinicLine } from "../useClinicLine";
import type { ReactNode } from "react";

type Props = { cx: number };

/**
 * Draws a clinic vehicle wheel at the supplied horizontal position for
 * `ClinicVehicle`.
 */
export function VehicleWheel({ cx }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <SteadyShape
      shape={{ kind: "circle", cx, cy: 20, r: 7 }}
      profile={tokens.sketch.shape}
      fill={tokens.color.ground}
      stroke={tokens.color.inactive}
      strokeWidth={useClinicLine("wheel")}
    />
  );
}
