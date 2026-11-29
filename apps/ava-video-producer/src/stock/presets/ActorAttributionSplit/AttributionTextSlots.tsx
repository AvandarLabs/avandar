import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AttributionTextSlotsContext } from "./AttributionTextSlotsContext";
import { getAttributionTextSlots } from "./getAttributionTextSlots";
import type { Input } from "./ActorAttributionSplit.schema";
import type { ReactNode } from "react";

type Props = { input: Input; children: ReactNode };

/**
 * Supplies shared fixed text geometry without introducing a painted wrapper.
 */
export function AttributionTextSlots({
  input,
  children,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getAttributionTextSlots({
    input,
    theme,
    canvas: { width: 960, height: 600 },
  });
  return (
    <AttributionTextSlotsContext.Provider value={slots}>
      {children}
    </AttributionTextSlotsContext.Provider>
  );
}
