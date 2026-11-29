import { FitText } from "../../primitives/FitText/FitText";
import { getFitTextSizeFromSlot } from "../../primitives/FitText/getFitTextSizeFromSlot";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  text?: string;
  color?: string;
};

/**
 * Paints one checked `linked-parameter-rehearsal` label directly through
 * `FitText`, allowing live numeric value updates against the frame-invariant
 * slot envelope without adding wrapper markup.
 */
export function RehearsalCheckedLabel({
  slotId,
  text,
  color,
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(slotId);
  const effectiveText = text ?? slot.text;
  const effectiveSlot =
    text === undefined ? slot : { ...slot, text: effectiveText };
  return (
    <FitText
      slotContext={effectiveSlot}
      text={effectiveText}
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
