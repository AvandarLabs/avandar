import { FitText } from "../../primitives/FitText/FitText";
import { useBatchTextSlot } from "./useBatchTextSlot";
import type { ReactNode } from "react";

type Props = { slotId: string; label: string; x: number; y: number };
/** Each item keeps its full label inside its own token slot. */
export function BatchItemLabel({
  slotId,
  label,
  x,
  y,
}: Readonly<Props>): ReactNode {
  const slot = useBatchTextSlot(slotId, x, y);
  return (
    <FitText
      slotContext={slot}
      text={label}
      x={x + 8}
      y={y + 18}
      width={84}
      fontSize={12}
      maxLines={3}
      normalizeWhitespace
      breakLongWords
    />
  );
}
