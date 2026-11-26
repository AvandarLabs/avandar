import { FitText } from "../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  text?: string;
  color?: string;
};

/**
 * Paints one checked `specimen-aliquot-balance` label directly through
 * `FitText`, keeping frame-invariant `envelopeTexts` intact for live volume
 * readouts.
 */
export function SpecimenCheckedLabel({
  slotId,
  text,
  color,
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(slotId);
  const activeText = text ?? slot.text;
  const slotContext = text === undefined ? slot : { ...slot, text: activeText };
  return (
    <FitText
      slotContext={slotContext}
      text={activeText}
      x={slot.x}
      y={slot.y}
      width={slot.width}
      fontSize={slot.fontSize as FitTextSize}
      maxLines={slot.maxLines}
      anchor={slot.anchor}
      breakLongWords={slot.breakLongWords}
      normalizeWhitespace={slot.normalizeWhitespace}
      color={color}
    />
  );
}
