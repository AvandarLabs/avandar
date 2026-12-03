import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import type { ReactNode } from "react";

/** Inputs used by ByteFileHeading for its parent scene. */
type Props = { label: string };

/** Renders the checked file caption for TransferContent. */
export function ByteFileHeading({ label }: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot("file.label");
  return (
    <LabelSlots
      slotContexts={[slot]}
      labels={[[label, slot.x, slot.y, slot.width, 20, slot.maxLines]]}
    />
  );
}
