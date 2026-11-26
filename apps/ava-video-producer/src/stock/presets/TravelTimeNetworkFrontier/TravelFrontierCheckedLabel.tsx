import { FitText } from "../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
};

/**
 * Paints one checked `travel-time-network-frontier` label inside a `<g>`
 * wrapper while preserving Classic SVG markup.
 */
export function TravelFrontierCheckedLabel({
  slotId,
}: Readonly<Props>): ReactNode {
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
        anchor={slot.anchor}
        breakLongWords={slot.breakLongWords}
        normalizeWhitespace={slot.normalizeWhitespace}
      />
    </g>
  );
}
