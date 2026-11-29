import { FitText } from "./FitText/FitText";
import { getFitTextSizeFromSlot } from "./FitText/getFitTextSizeFromSlot";
import { useStockWrappedTextSlot } from "./useStockWrappedTextSlot";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  color?: string;
};

/**
 * Renders one checked wrapped stock text slot through `FitText` without
 * adding wrapper SVG markup.
 *
 * Use it in stock preset label components that paint a declared wrapped slot
 * directly from `StockTextSlotsContext`, for example static callout labels or
 * axis annotations.
 */
export function StockCheckedLabel({
  slotId,
  color,
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(slotId);
  return (
    <FitText
      slotContext={slot}
      text={slot.text}
      x={slot.x}
      y={slot.y}
      width={slot.width}
      fontSize={getFitTextSizeFromSlot(slot)}
      maxLines={slot.maxLines}
      anchor={slot.anchor}
      breakLongWords={slot.breakLongWords}
      normalizeWhitespace={slot.normalizeWhitespace}
      color={color}
    />
  );
}
