import { FitText } from "../../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import type { ReactNode } from "react";

type Props = {
  index: number;
  isReadyState: boolean;
  status: {
    text: string;
    x: number;
    y: number;
    width: number;
    maxLines: number;
    anchor: "start" | "middle";
    color: string;
  };
};

/** Paints one checked participant waiting or ready status label. */
export function ReadinessRibbonStatusLabel({
  index,
  isReadyState,
  status,
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(
    `participants.${index}.${isReadyState ? "ready" : "waiting"}`,
  );
  return (
    <FitText
      slotContext={slot}
      fontSize={12}
      breakLongWords
      normalizeWhitespace
      {...status}
    />
  );
}
