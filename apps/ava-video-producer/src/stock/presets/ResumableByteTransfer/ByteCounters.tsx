import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { Input } from "./ResumableByteTransfer.schema";
import type { ReactNode } from "react";

type Props = { input: Input; confirmed: number; remaining: number };
/**
 * The two counters always partition the exact file size, with offsets hidden.
 */
export function ByteCounters({
  input,
  confirmed,
  remaining,
}: Readonly<Props>): ReactNode {
  const confirmedLabel = useStockWrappedTextSlot("labels.confirmed");
  const remainingLabel = useStockWrappedTextSlot("labels.remaining");
  const confirmedSlot = useStockWrappedTextSlot("counters.confirmed");
  const remainingSlot = useStockWrappedTextSlot("counters.remaining");
  const confirmedUnit = useStockWrappedTextSlot("labels.unit.confirmed");
  const remainingUnit = useStockWrappedTextSlot("labels.unit.remaining");
  const confirmedText = `${confirmed} / ${input.file.sizeBytes}`;
  const remainingText = String(remaining);
  const contexts = [
    confirmedLabel,
    remainingLabel,
    { ...confirmedSlot, text: confirmedText },
    { ...remainingSlot, text: remainingText },
    confirmedUnit,
    remainingUnit,
  ];
  const sizes = [14, 14, 20, 20, 14, 14] as const;
  return (
    <g
      data-byte-counters="true"
      data-confirmed-bytes={confirmed}
      data-remaining-bytes={remaining}
    >
      <LabelSlots
        slotContexts={contexts}
        labels={contexts.map((slot, index) => {
          return [
            slot.text,
            slot.x,
            slot.y,
            slot.width,
            sizes[index],
            slot.maxLines,
          ];
        })}
      />
    </g>
  );
}
