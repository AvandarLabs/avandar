import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AreaTextSlotsContext } from "./AreaTextSlotsContext";
import { getProportionalSymbolAreaTextSlots } from "./getProportionalSymbolAreaTextSlots";
import type { Input } from "./ProportionalSymbolArea.schema";
import type { ReactNode } from "react";

type Props = { input: Input; children: ReactNode };

/** Supplies the pure full-reveal slots to area-symbol drawing consumers. */
export function AreaTextSlots({ input, children }: Readonly<Props>): ReactNode {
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
