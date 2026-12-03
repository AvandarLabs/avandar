import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { ReactNode } from "react";

type Props = {
  kind: "source" | "excluded" | "transferred";
  label: string;
  x: number;
  width: number;
};

/** Renders one checked accounting label without its numeric total row. */
export function PushdownCountLabelOnly({
  kind,
  label,
  x,
  width,
}: Readonly<Props>): ReactNode {
  const labelSlot = useStockWrappedTextSlot(`ledger.${kind}.label`);
  return (
    <LabelSlots
      labels={[[label, x, 506, width, 12, 3]]}
      slotContexts={[labelSlot]}
    />
  );
}
