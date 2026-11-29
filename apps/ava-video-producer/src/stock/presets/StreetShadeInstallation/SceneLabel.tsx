import { FitText } from "../../primitives/FitText/FitText";
import { getFitTextSizeFromSlot } from "../../primitives/FitText/getFitTextSizeFromSlot";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { WrappedTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  text?: string;
  color?: string;
};

function _assertLiveTextMatchesSlot(
  slot: Readonly<WrappedTextSlot>,
  text: string,
): void {
  const allowedTexts = new Set([slot.text, ...(slot.envelopeTexts ?? [])]);
  if (!allowedTexts.has(text)) {
    throw new Error(`${slot.item}/${slot.slotId}: invalid-input slotContext`);
  }
}

/** Fixed readable checked labels verify live text against the declared slot. */
export function SceneLabel({
  slotId,
  text,
  color,
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(slotId);
  const activeText = text ?? slot.text;
  _assertLiveTextMatchesSlot(slot, activeText);
  const slotContext = text === undefined ? slot : { ...slot, text: activeText };
  return (
    <FitText
      slotContext={slotContext}
      text={activeText}
      x={slot.x}
      y={slot.y}
      width={slot.width}
      maxLines={slot.maxLines}
      fontSize={getFitTextSizeFromSlot(slot)}
      color={color}
      normalizeWhitespace={slot.normalizeWhitespace}
      breakLongWords={slot.breakLongWords}
    />
  );
}
