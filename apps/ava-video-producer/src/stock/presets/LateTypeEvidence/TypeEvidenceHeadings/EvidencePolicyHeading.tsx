import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import type { Input } from "../LateTypeEvidence.schema";
import type { ReactNode } from "react";

/** Inputs used by EvidencePolicyHeading for its parent scene. */
type Props = { input: Input };

/** Renders the selected checked policy caption for TypeEvidenceHeadings. */
export function EvidencePolicyHeading({ input }: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(
    input.policy === "widen-to-text" ? "labels.text" : "labels.review",
  );
  return (
    <LabelSlots
      slotContexts={[slot]}
      labels={[[slot.text, slot.x, slot.y, slot.width, 12, slot.maxLines]]}
    />
  );
}
