import { getFitTextSizeFromSlot } from "../../primitives/FitText/getFitTextSizeFromSlot";
import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
};

/**
 * Paints one checked `benefit-shortfall-correction` wrapped label inside the
 * exact `LabelSlots` `<g>` wrapper to preserve Classic SVG markup.
 */
export function BenefitCheckedLabelSlot({
  slotId,
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(slotId);
  return (
    <LabelSlots
      labels={[
        [
          slot.text,
          slot.x,
          slot.y,
          slot.width,
          getFitTextSizeFromSlot(slot),
          slot.maxLines,
        ],
      ]}
      slotContexts={[slot]}
    />
  );
}
