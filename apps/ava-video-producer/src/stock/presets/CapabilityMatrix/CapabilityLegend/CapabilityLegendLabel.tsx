import { FitText } from "../../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import type { ComponentProps, ReactNode } from "react";

type Props = ComponentProps<typeof FitText> & { slotId: string };

/** Draws `CapabilityLegend`'s state label from its checked slot. */
export function CapabilityLegendLabel({
  slotId,
  ...props
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(slotId);
  return <FitText {...props} slotContext={slot} />;
}
