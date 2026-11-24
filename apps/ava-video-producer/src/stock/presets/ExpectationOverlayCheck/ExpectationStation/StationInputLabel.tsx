import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import type { ReactNode } from "react";

/** Inputs used by StationInputLabel for its parent scene. */
type Props = { index: number };

/** Renders the checked optional input caption for ExpectationStation. */
export function StationInputLabel({ index }: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(`tests.${index}.inputLabel`);
  return (
    <LabelSlots
      slotContexts={[slot]}
      labels={[[slot.text, slot.x, slot.y, slot.width, 12, slot.maxLines]]}
    />
  );
}
