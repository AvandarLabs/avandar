import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useHolderLine } from "../../../primitives/useHolderLine";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AQUIFER_PLACES } from "../aquiferPlaces.constants";
import type { ReactNode } from "react";

/**
 * The pane around the request. It has no connection to the tank, because a
 * request is not water.
 */
export function RequestPane(): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <SteadyRect
      {...AQUIFER_PLACES.request}
      data-request-pane
      rx={scales.corner(corner.cell)}
      fill="none"
      stroke={useHolderLine()}
      strokeWidth={useCappedStroke("hairline")}
      strokeDasharray={atomic.dash.wide.join(" ")}
    />
  );
}
