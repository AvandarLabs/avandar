import { FitText } from "../../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import type { ComponentProps, ReactNode } from "react";

type Props = ComponentProps<typeof FitText> & { slotId: string };

/** Draws `CapabilityCell`'s enabled note from its checked local slot. */
export function CapabilityNote({
  slotId,
  ...props
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(slotId);
  return <FitText {...props} slotContext={slot} />;
}
