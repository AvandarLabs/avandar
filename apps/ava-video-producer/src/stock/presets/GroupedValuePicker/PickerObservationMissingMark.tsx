import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { ReactNode } from "react";

type Props = {
  index: number;
  x: number;
};

/** Renders the checked null symbol inside a missing observation tile. */
export function PickerObservationMissingMark({
  index,
  x,
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(`observations.${index}.missingMark`);
  return (
    <LabelSlots
      labels={[["∅", x + 120, 180, 16, 12, 1]]}
      slotContexts={[slot]}
    />
  );
}
