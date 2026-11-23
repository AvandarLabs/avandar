import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ArgumentTextSlotsContext } from "./ArgumentTextSlotsContext";
import { getArgumentTextSlots } from "./getArgumentTextSlots";
import type { Input } from "./ArgumentBridge.schema";
import type { ReactNode } from "react";
/**
 * Supplies intrinsic full-state geometry before the bridge applies frame
 * poses.
 */
export function ArgumentTextSlots({
  input,
  children,
}: Readonly<{ input: Input; children: ReactNode }>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getArgumentTextSlots({
    input,
    theme,
    canvas: { width: 960, height: 600 },
  });
  return (
    <ArgumentTextSlotsContext.Provider value={slots}>
      {children}
    </ArgumentTextSlotsContext.Provider>
  );
}
