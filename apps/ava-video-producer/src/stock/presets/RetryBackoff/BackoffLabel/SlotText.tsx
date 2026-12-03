import { FitText } from "../../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  text: string;
  color?: string;
};
/** One fitted line of text inside an attempt's label slot. */
export function SlotText({ text, slotId, color }: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(slotId);
  return (
    <FitText
      slotContext={slot}
      text={text}
      x={slot.x}
      y={slot.y}
      width={slot.width}
      fontSize={14}
      maxLines={slot.maxLines}
      normalizeWhitespace
      breakLongWords
      color={color}
    />
  );
}
