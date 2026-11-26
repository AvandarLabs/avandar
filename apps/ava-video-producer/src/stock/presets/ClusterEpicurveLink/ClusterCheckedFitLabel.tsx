import { FitText } from "../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
};

/**
 * Paints one checked `cluster-epicurve-link` wrapped label from preflight
 * geometry while keeping Classic SVG markup exact.
 */
export function ClusterCheckedFitLabel({ slotId }: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(slotId);
  return (
    <FitText
      text={slot.text}
      x={slot.x}
      y={slot.y}
      width={slot.width}
      fontSize={slot.fontSize as FitTextSize}
      maxLines={slot.maxLines}
      anchor={slot.anchor}
      breakLongWords={slot.breakLongWords}
      normalizeWhitespace={slot.normalizeWhitespace}
      slotContext={slot}
    />
  );
}
