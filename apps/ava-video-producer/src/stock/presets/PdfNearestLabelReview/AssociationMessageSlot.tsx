import { getFitTextSizeFromSlot } from "../../primitives/FitText/getFitTextSizeFromSlot";
import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
};

/** Renders one conditional association status message from its checked slot. */
export function AssociationMessageSlot({ slotId }: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(slotId);
  return (
    <LabelSlots
      labels={[
        [
          slot.text,
          slot.x,
          slot.y,
          slot.width,
          getFitTextSizeFromSlot(slot),
          slot.maxLines,
        ],
      ]}
      slotContexts={[slot]}
    />
  );
}
