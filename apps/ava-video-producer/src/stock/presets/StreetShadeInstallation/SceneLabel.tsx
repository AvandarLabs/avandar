import { FitText } from "../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  color?: string;
};

/** Fixed readable checked labels keep exact authored copy in aria. */
export function SceneLabel({ slotId, color }: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(slotId);
  return (
    <FitText
      slotContext={slot}
      text={slot.text}
      x={slot.x}
      y={slot.y}
      width={slot.width}
      maxLines={slot.maxLines}
      fontSize={slot.fontSize as FitTextSize}
      color={color}
      normalizeWhitespace={slot.normalizeWhitespace}
      breakLongWords={slot.breakLongWords}
    />
  );
}
