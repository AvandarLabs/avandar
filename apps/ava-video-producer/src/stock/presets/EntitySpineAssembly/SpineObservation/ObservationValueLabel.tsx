import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import type { ReactNode } from "react";

type Props = {
  originalIndex: number;
  value: number;
  y: number;
};

/** Renders one observation card's resting value for `SpineObservation`. */
export function ObservationValueLabel({
  originalIndex,
  value,
  y,
}: Readonly<Props>): ReactNode {
  const valueSlot = useStockWrappedTextSlot(
    `observations.${originalIndex}.value`,
  );
  return (
    <LabelSlots
      slotContexts={[valueSlot]}
      labels={[[String(value), 60, y, 320, 12, 1]]}
    />
  );
}
