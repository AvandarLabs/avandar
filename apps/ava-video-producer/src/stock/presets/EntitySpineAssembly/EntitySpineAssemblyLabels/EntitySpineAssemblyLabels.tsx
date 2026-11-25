import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import type { EntitySpineAssembly } from "../EntitySpineAssembly";
import type { ReactNode } from "react";

type Props = {
  input: Parameters<typeof EntitySpineAssembly>[0]["input"];
  frame: Parameters<typeof EntitySpineAssembly>[0]["frame"];
};

/** Renders the labels with authored geometry. */
export function EntitySpineAssemblyLabels({
  input,
  frame,
}: Readonly<Props>): ReactNode {
  const contextSlot = useStockWrappedTextSlot("copy.context");
  const beforeSlot = useStockWrappedTextSlot("copy.before");
  const afterSlot = useStockWrappedTextSlot("copy.after");
  const fieldLabelSlot = useStockWrappedTextSlot("field.label");
  const fieldUnitSlot = useStockWrappedTextSlot("field.unit");
  return (
    <LabelSlots
      slotContexts={[
        contextSlot,
        frame >= 140 ? afterSlot : beforeSlot,
        fieldLabelSlot,
        fieldUnitSlot,
      ]}
      labels={[
        [input.copy.context, 50, 580, 850, 14, 1],
        [
          frame >= 140 ? input.copy.after : input.copy.before,
          50,
          30,
          850,
          14,
          1,
        ],
        [input.field.label, 460, 62, 440, 16, 2],
        [input.field.unit, 460, 102, 440, 12, 1],
      ]}
    />
  );
}
