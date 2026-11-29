import { FitText } from "../../primitives/FitText/FitText";
import { getFitTextSizeFromSlot } from "../../primitives/FitText/getFitTextSizeFromSlot";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  text: string;
  color?: string;
};

/**
 * Paints one checked `population-normalized-map` label through `FitText`,
 * validating live text against the declared slot and `envelopeTexts` without
 * adding wrapper markup.
 */
export function PopulationCheckedLabel({
  slotId,
  text,
  color,
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(slotId);
  const allowedTexts = new Set(slot.envelopeTexts ?? []);
  if (text !== slot.text && !allowedTexts.has(text)) {
    throw new Error(`${slot.item}/${slot.slotId}: invalid-input slotContext`);
  }
  const effectiveSlot = text === slot.text ? slot : { ...slot, text };
  return (
    <FitText
      slotContext={effectiveSlot}
      text={text}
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
