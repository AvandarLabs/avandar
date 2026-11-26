import { FitText } from "../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
  anchor?: "start" | "middle" | "end";
  color?: string;
  breakLongWords?: boolean;
};

/**
 * Renders one checked wrapped label slot inside `OutreachHouseholdRevisits`,
 * validating dynamic frame values against declared `envelopeTexts`.
 */
export function OutreachCheckedLabel({
  slotId,
  text,
  x,
  y,
  width,
  fontSize,
  maxLines,
  anchor = "start",
  color,
  breakLongWords = true,
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(slotId);
  if (text !== slot.text && !slot.envelopeTexts?.includes(text)) {
    throw new Error(`${slot.item}/${slot.slotId}: invalid-input slotContext`);
  }
  return (
    <FitText
      text={text}
      x={x}
      y={y}
      width={width}
      fontSize={fontSize}
      maxLines={maxLines}
      anchor={anchor}
      color={color}
      breakLongWords={breakLongWords}
      normalizeWhitespace
      slotContext={text === slot.text ? slot : { ...slot, text }}
    />
  );
}
