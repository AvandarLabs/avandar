import { Text } from "../../graphics-common/Text";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  displayedQuantity: number;
};

/**
 * Paints one checked animated aggregate count in the `question` role while
 * retaining its frame-invariant `envelopeTexts` domain.
 */
export function SampleSummaryCount({
  slotId,
  displayedQuantity,
}: Readonly<Props>): ReactNode {
  const slot = useStockRawTextSlot(slotId);
  return (
    <Text
      x={slot.x}
      y={slot.y}
      role="question"
      slotContext={{ ...slot, text: String(displayedQuantity) }}
    >
      {displayedQuantity}
    </Text>
  );
}
