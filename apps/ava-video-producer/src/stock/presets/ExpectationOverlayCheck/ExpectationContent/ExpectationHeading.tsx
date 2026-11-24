import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import type { ReactNode } from "react";

/** Renders the checked example caption for ExpectationContent. */
export function ExpectationHeading(): ReactNode {
  const slot = useStockWrappedTextSlot("exampleLabel");
  return (
    <LabelSlots
      slotContexts={[slot]}
      labels={[[slot.text, slot.x, slot.y, slot.width, 16, slot.maxLines]]}
    />
  );
}
