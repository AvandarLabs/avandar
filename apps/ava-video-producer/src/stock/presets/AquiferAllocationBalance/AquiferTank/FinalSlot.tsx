import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useHolderLine } from "../../../primitives/useHolderLine";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AQUIFER_PLACES } from "../aquiferPlaces.constants";
import type { ReactNode } from "react";

const { amountY, final } = AQUIFER_PLACES.readouts;
/** The line lies just under the baseline of the amount. */
const SLOT = `M${final.x} ${amountY + 2} h64`;

/** The open place of the end value, while water still moves. */
export function FinalSlot(): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  return (
    <SteadyShape
      data-final-slot
      shape={{ kind: "path", d: SLOT }}
      profile={sketch.shape}
      stroke={useHolderLine()}
      strokeWidth={useCappedStroke("hairline")}
      strokeDasharray={atomic.dash.short.join(" ")}
    />
  );
}
