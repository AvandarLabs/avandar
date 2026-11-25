import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { Input } from "./RepeatingBlocksToTable.schema";
import type { ReactNode } from "react";

type Props = {
  field: Input["fields"][number];
  index: number;
};

/** Paints one checked output column heading for `TableFieldHeadings`. */
export function TableFieldHeadingItem({
  field,
  index,
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(`fields.${index}.label`);
  return (
    <g>
      <rect
        data-output-field={field.id}
        x={300 + index * 208}
        y={185}
        width={192}
        height={48}
        fill="none"
      />
      <LabelSlots
        labels={[[field.label, 310 + index * 208, 199, 172, 12, 3]]}
        slotContexts={[slot]}
      />
    </g>
  );
}
