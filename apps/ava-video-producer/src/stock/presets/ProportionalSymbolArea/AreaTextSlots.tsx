import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AreaTextSlotsContext } from "./AreaTextSlotsContext";
import { getProportionalSymbolAreaTextSlots } from "./getProportionalSymbolAreaTextSlots";
import type { Input } from "./ProportionalSymbolArea.schema";
import type { ReactNode } from "react";
/** Supplies the pure full-reveal slots to area-symbol drawing consumers. */
export function AreaTextSlots({
  input,
  children,
}: Readonly<{ input: Input; children: ReactNode }>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getProportionalSymbolAreaTextSlots({
    input,
    theme,
    canvas: { width: 960, height: 600 },
  });
  return (
    <AreaTextSlotsContext.Provider value={slots}>
      {children}
    </AreaTextSlotsContext.Provider>
  );
}
