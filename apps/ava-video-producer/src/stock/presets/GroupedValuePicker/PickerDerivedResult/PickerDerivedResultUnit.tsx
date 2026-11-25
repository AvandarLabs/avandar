import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import type { ReactNode } from "react";

type Props = {
  unit: string;
};

/** Renders the checked derived-result unit caption when a value is non-null. */
export function PickerDerivedResultUnit({ unit }: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot("derivedResult.unit");
  return (
    <LabelSlots labels={[[unit, 660, 495, 237, 14, 3]]} slotContexts={[slot]} />
  );
}
