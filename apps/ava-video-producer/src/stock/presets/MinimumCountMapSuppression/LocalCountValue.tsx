import { FitText } from "../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { ReactNode } from "react";

type Props = { count: number; index: number; x: number; y: number };
/**
 * Analytical numerical copy stays readable independently of public suppression.
 */
export function LocalCountValue({
  count: numRecords,
  index,
  x,
  y,
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(`cells.${index}.local.count`);
  return (
    <g>
      <FitText
        text={String(numRecords)}
        x={x + 85}
        y={y + 78}
        width={80}
        fontSize={20}
        maxLines={1}
        anchor="middle"
        slotContext={slot}
      />
      <rect
        data-local-count={numRecords}
        x={x + 60}
        y={y + 58}
        width={50}
        height={28}
        fill="none"
      />
    </g>
  );
}
