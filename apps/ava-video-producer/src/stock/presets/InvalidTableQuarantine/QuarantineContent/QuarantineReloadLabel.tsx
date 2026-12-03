import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import type { ReactNode } from "react";

/** Inputs used by QuarantineReloadLabel for its parent scene. */
type Props = { label: string };

/** Renders the checked reload caption for QuarantineContent. */
export function QuarantineReloadLabel({ label }: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot("labels.reload");
  return (
    <LabelSlots
      slotContexts={[slot]}
      labels={[[label, slot.x, slot.y, slot.width, 16, slot.maxLines]]}
    />
  );
}
