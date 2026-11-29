import { FitText } from "../../primitives/FitText/FitText";
import { getFitTextSizeFromSlot } from "../../primitives/FitText/getFitTextSizeFromSlot";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  text: string;
};

/**
 * Paints one checked `public-works-measurement-check` label through `FitText`
 * after verifying its live text matches the declared slot without extra markup.
 */
export function MeasurementCheckedLabel({
  slotId,
  text,
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(slotId);
  if (text !== slot.text) {
    throw new Error(`${slot.item}/${slot.slotId}: invalid-input slotContext`);
  }
  return (
    <FitText
      slotContext={slot}
      text={text}
      x={slot.x}
      y={slot.y}
      width={slot.width}
      fontSize={getFitTextSizeFromSlot(slot)}
      maxLines={slot.maxLines}
      anchor={slot.anchor}
      breakLongWords={slot.breakLongWords}
      normalizeWhitespace={slot.normalizeWhitespace}
    />
  );
}
