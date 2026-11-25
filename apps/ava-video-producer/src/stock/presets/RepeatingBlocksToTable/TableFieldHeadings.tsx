import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { TableFieldHeadingItem } from "./TableFieldHeadingItem";
import type { Input } from "./RepeatingBlocksToTable.schema";
import type { ReactNode } from "react";
/** Inputs for TableFieldHeadings. */
type Props = { input: Input; frame: number };
/**
 * Field ordering owns output columns without changing keyed cell membership.
 */
export function TableFieldHeadings({
  input,
  frame,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const resultSlot = useStockWrappedTextSlot("copy.result");
  return (
    <g opacity={motion.reveal(frame, 106)}>
      <LabelSlots
        labels={[[input.copy.result, 300, 145, 608, 14, 2]]}
        slotContexts={[resultSlot]}
      />
      {input.fields.map((field, index) => {
        return (
          <TableFieldHeadingItem key={field.id} field={field} index={index} />
        );
      })}
    </g>
  );
}
