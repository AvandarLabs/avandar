import { Text } from "../../graphics-common/Text";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  displayedQuantity: number;
};

function _assertLiveCountMatchesSlot(
  slot: Readonly<SingleLineTextSlot>,
  text: string,
): void {
  const allowedTexts = new Set([slot.text, ...(slot.envelopeTexts ?? [])]);
  if (!allowedTexts.has(text)) {
    throw new Error(`${slot.item}/${slot.slotId}: invalid-input slotContext`);
  }
}

/**
 * Paints one checked animated aggregate count in the `question` role after
 * verifying the displayed value stays within its frame-invariant envelope.
 */
export function SampleSummaryCount({
  slotId,
  displayedQuantity,
}: Readonly<Props>): ReactNode {
  const slot = useStockRawTextSlot(slotId);
  const activeText = String(displayedQuantity);
  _assertLiveCountMatchesSlot(slot, activeText);
  return (
    <Text
      x={slot.x}
      y={slot.y}
      role="question"
      slotContext={{ ...slot, text: activeText }}
    >
      {displayedQuantity}
    </Text>
  );
}
