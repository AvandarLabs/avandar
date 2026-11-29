import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCoordinateQualityTriageTextSlots } from "./getCoordinateQualityTriageTextSlots";
import { TriageTextSlotsContext } from "./TriageTextSlotsContext";
import type { Input } from "./CoordinateQualityTriage.schema";
import type { ReactNode } from "react";

type Props = { input: Input; children: ReactNode };

/** Supplies intrinsic text slots to the triage drawing children. */
export function TriageTextSlots({
  input,
  children,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getCoordinateQualityTriageTextSlots({
    input,
    theme,
    canvas: { width: 960, height: 600 },
  });
  return (
    <TriageTextSlotsContext.Provider value={slots}>
      {children}
    </TriageTextSlotsContext.Provider>
  );
}
