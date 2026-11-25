import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { Input } from "./QueryColumnCacheGrowth.schema";
import type { ReactNode } from "react";

type Props = {
  copy: Input["copy"];
  frame: number;
};

/** Renders the context footer and phase-switched before/after heading. */
export function CachePhaseCopyLabels({
  copy,
  frame,
}: Readonly<Props>): ReactNode {
  const contextSlot = useStockWrappedTextSlot("copy.context");
  const beforeSlot = useStockWrappedTextSlot("copy.before");
  const afterSlot = useStockWrappedTextSlot("copy.after");
  const phaseSlot = frame >= 140 ? afterSlot : beforeSlot;
  return (
    <LabelSlots
      labels={[
        [copy.context, 60, 580, 840, 14, 1],
        [phaseSlot.text, 250, 30, 650, 14, 2],
      ]}
      slotContexts={[contextSlot, phaseSlot]}
    />
  );
}
