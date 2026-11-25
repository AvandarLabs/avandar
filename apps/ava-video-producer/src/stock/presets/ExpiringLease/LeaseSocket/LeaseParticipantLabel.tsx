import { FitText } from "../../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import type { ReactNode } from "react";

type Props = {
  index: number;
  label: string;
  x: number;
};

/** Paints one checked participant label above its socket for `LeaseSocket`. */
export function LeaseParticipantLabel({
  index,
  label,
  x,
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(`participants.${index}.label`);
  return (
    <FitText
      slotContext={slot}
      text={label}
      x={x}
      y={100}
      width={170}
      fontSize={12}
      maxLines={3}
      anchor="middle"
      breakLongWords
      normalizeWhitespace
    />
  );
}
