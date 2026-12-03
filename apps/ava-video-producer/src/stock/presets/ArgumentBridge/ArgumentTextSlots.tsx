import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ArgumentTextSlotsContext } from "./ArgumentTextSlotsContext";
import { getArgumentTextSlots } from "./getArgumentTextSlots";
import type { Input } from "./ArgumentBridge.schema";
import type { ReactNode } from "react";

type Props = { input: Input; children: ReactNode };

/**
 * Supplies intrinsic full-state geometry before the bridge applies frame
 * poses.
 */
export function ArgumentTextSlots({
  input,
  children,
}: Readonly<Props>): ReactNode {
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
