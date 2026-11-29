import { getFitTextSizeFromSlot } from "../../primitives/FitText/getFitTextSizeFromSlot";
import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { LiteralDataText } from "../../primitives/LiteralDataText/LiteralDataText";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { ReactNode } from "react";

/** Renders the checked distance-ratio label and literal ratio value. */
export function AssociationRatioStatus(): ReactNode {
  const labelSlot = useStockWrappedTextSlot("status.ratioLabel");
  const valueSlot = useStockRawTextSlot("status.ratioValue");
  return (
    <g data-ratio-value="true">
      <LabelSlots
        labels={[
          [
            labelSlot.text,
            labelSlot.x,
            labelSlot.y,
            labelSlot.width,
            getFitTextSizeFromSlot(labelSlot),
            labelSlot.maxLines,
          ],
        ]}
        slotContexts={[labelSlot]}
      />
      <LiteralDataText
        slotContext={valueSlot}
        value={valueSlot.text}
        x={valueSlot.x}
        y={valueSlot.y}
      />
    </g>
  );
}
