import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import { inferredLayoutMessage } from "../PdfGridReconstruction.controls";
import type { ReactNode } from "react";

/**
 * Renders the checked whitespace inference qualifier exclusively for
 * `GridSceneHeadings`.
 */
export function InferredLayoutHeading(): ReactNode {
  const slot = useStockWrappedTextSlot("signal.inferredLayout");
  return (
    <LabelSlots
      labels={[[inferredLayoutMessage.message, 52, 122, 856, 12, 1]]}
      slotContexts={[slot]}
    />
  );
}
