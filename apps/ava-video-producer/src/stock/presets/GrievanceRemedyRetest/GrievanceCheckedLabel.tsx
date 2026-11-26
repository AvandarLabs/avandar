import { FitText } from "../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
};

/**
 * Paints one checked `grievance-remedy-retest` label wrapped in its authored
 * SVG group so Classic markup remains byte-identical.
 */
export function GrievanceCheckedLabel({ slotId }: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(slotId);
  return (
    <g>
      <FitText
        slotContext={slot}
        text={slot.text}
        x={slot.x}
        y={slot.y}
        width={slot.width}
        fontSize={slot.fontSize as FitTextSize}
        maxLines={slot.maxLines}
        normalizeWhitespace={slot.normalizeWhitespace}
        breakLongWords={slot.breakLongWords}
      />
    </g>
  );
}
