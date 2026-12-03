import { FitText } from "../../primitives/FitText/FitText";
import { getFitTextSizeFromSlot } from "../../primitives/FitText/getFitTextSizeFromSlot";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { WrappedTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  text?: string;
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

/**
 * Paints one checked `travel-time-network-frontier` label inside a `<g>`
 * wrapper while preserving Classic SVG markup.
 */
export function TravelFrontierCheckedLabel({
  slotId,
  text,
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(slotId);
  const activeText = text ?? slot.text;
  _assertLiveTextMatchesSlot(slot, activeText);
  const slotContext = text === undefined ? slot : { ...slot, text: activeText };
  return (
    <g>
      <FitText
        slotContext={slotContext}
        text={activeText}
        x={slot.x}
        y={slot.y}
        width={slot.width}
        fontSize={getFitTextSizeFromSlot(slot)}
        maxLines={slot.maxLines}
        anchor={slot.anchor}
        breakLongWords={slot.breakLongWords}
        normalizeWhitespace={slot.normalizeWhitespace}
      />
    </g>
  );
}
