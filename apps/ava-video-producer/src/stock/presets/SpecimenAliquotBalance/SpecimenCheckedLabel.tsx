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

function _isInNumericEnvelope(
  envelopeTexts: readonly string[] | undefined,
  text: string,
): boolean {
  if (!envelopeTexts || envelopeTexts.length === 0 || !/^\d+\.\d$/.test(text)) {
    return false;
  }
  const values = envelopeTexts.map(Number).filter(Number.isFinite);
  if (values.length === 0) {
    return false;
  }
  const numericValue = Number(text);
  return (
    numericValue >= Math.min(...values) - 1e-6 &&
    numericValue <= Math.max(...values) + 1e-6
  );
}

function _assertLiveTextMatchesSlot(
  slot: Readonly<WrappedTextSlot>,
  text: string,
): void {
  const allowedTexts = new Set([slot.text, ...(slot.envelopeTexts ?? [])]);
  if (
    allowedTexts.has(text) ||
    _isInNumericEnvelope(slot.envelopeTexts, text)
  ) {
    return;
  }
  throw new Error(`${slot.item}/${slot.slotId}: invalid-input slotContext`);
}

/**
 * Paints one checked `specimen-aliquot-balance` label through `FitText` after
 * verifying live text matches the declared slot or volume envelope.
 */
export function SpecimenCheckedLabel({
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
      fontSize={getFitTextSizeFromSlot(slot)}
      maxLines={slot.maxLines}
      anchor={slot.anchor}
      breakLongWords={slot.breakLongWords}
      normalizeWhitespace={slot.normalizeWhitespace}
      color={color}
    />
  );
}
