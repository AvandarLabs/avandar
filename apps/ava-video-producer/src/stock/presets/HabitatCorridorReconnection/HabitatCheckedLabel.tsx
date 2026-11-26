import { FitText } from "../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
};

/**
 * Paints one checked `habitat-corridor-reconnection` label directly via
 * `FitText` so Classic SVG markup stays byte-identical.
 */
export function HabitatCheckedLabel({ slotId }: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(slotId);
  return (
    <FitText
      slotContext={slot}
      text={slot.text}
      x={slot.x}
      y={slot.y}
      width={slot.width}
      fontSize={slot.fontSize as FitTextSize}
      maxLines={slot.maxLines}
      breakLongWords={slot.breakLongWords}
      normalizeWhitespace={slot.normalizeWhitespace}
    />
  );
}
