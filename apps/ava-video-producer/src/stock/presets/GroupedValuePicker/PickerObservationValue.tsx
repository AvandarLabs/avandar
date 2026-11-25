import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { ReactNode } from "react";

type Props = {
  index: number;
  x: number;
  text: string;
};

/** Renders the checked numeric or missing label inside an observation tile. */
export function PickerObservationValue({
  index,
  x,
  text,
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(`observations.${index}.value`);
  return (
    <LabelSlots
      labels={[[text, x + 8, 224, 128, 12, 5]]}
      slotContexts={[slot]}
    />
  );
}
