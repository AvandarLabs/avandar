import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { ReactNode } from "react";

type Props = {
  kind: "source" | "excluded" | "transferred";
  label: string;
  value: number;
  rowUnit: string;
  x: number;
  width: number;
};

/** Renders checked accounting label and total count in one LabelSlots group. */
export function PushdownCountWithTotal({
  kind,
  label,
  value,
  rowUnit,
  x,
  width,
}: Readonly<Props>): ReactNode {
  const labelSlot = useStockWrappedTextSlot(`ledger.${kind}.label`);
  const totalSlot = useStockWrappedTextSlot(`ledger.${kind}.total`);
  return (
    <LabelSlots
      labels={[
        [label, x, 506, width, 12, 3],
        [`${value} ${rowUnit}`, x, 558, width, 12, 3],
      ]}
      slotContexts={[labelSlot, totalSlot]}
    />
  );
}
