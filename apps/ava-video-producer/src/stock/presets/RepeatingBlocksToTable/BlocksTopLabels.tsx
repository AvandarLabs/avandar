import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { Input } from "./RepeatingBlocksToTable.schema";
import type { ReactNode } from "react";

type Props = {
  copy: Input["copy"];
};

/** Paints checked top context and source headings for the preset. */
export function BlocksTopLabels({ copy }: Readonly<Props>): ReactNode {
  const contextSlot = useStockWrappedTextSlot("copy.context");
  const sourceSlot = useStockWrappedTextSlot("copy.source");
  return (
    <LabelSlots
      labels={[
        [copy.context, 52, 40, 856, 18, 2],
        [copy.source, 52, 96, 856, 14, 2],
      ]}
      slotContexts={[contextSlot, sourceSlot]}
    />
  );
}
