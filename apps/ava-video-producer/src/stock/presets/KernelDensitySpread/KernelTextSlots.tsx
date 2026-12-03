import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getKernelDensitySpreadTextSlots } from "./getKernelDensitySpreadTextSlots";
import { getKernelRadiusTextFromRadius } from "./getKernelRadiusTextEnvelope/getKernelRadiusTextEnvelope";
import { KernelTextSlotsContext } from "./KernelTextSlotsContext";
import type { Input } from "./KernelDensitySpread.schema";
import type { ReactNode } from "react";

type Props = { input: Input; radius: number; children: ReactNode };

/** Supplies the intrinsic envelope and current radius source to drawing. */
export function KernelTextSlots({
  input,
  radius,
  children,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getKernelDensitySpreadTextSlots({
    input,
    theme,
    canvas: { width: 960, height: 600 },
  }).map((slot) => {
    return slot.slotId === "radii"
      ? { ...slot, text: getKernelRadiusTextFromRadius(radius) }
      : slot;
  });
  return (
    <KernelTextSlotsContext.Provider value={slots}>
      {children}
    </KernelTextSlotsContext.Provider>
  );
}
