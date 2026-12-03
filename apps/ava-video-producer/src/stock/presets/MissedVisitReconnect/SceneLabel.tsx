import { FitText } from "../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  text: string;
  x: number;
  y: number;
  width: number;
  lines?: number;
  color?: string;
};
/** Fixed readable labels preserve original authored copy in aria. */
export function SceneLabel({
  slotId,
  text,
  x,
  y,
  width,
  lines = 3,
  color,
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(slotId);
  return (
    <FitText
      text={text}
      x={x}
      y={y}
      width={width}
      fontSize={12}
      maxLines={lines}
      breakLongWords
      normalizeWhitespace
      color={color}
      slotContext={slot}
    />
  );
}
