import { FitText } from "../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  text: string;
  y: number;
  fontSize: FitTextSize;
  color?: string;
};

/** Paints one centered checked bottom caption line for `ReadinessCaptions`. */
export function ReadinessCaptionLine({
  slotId,
  text,
  y,
  fontSize,
  color,
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(slotId);
  return (
    <FitText
      slotContext={slot}
      text={text}
      x={480}
      y={y}
      width={850}
      fontSize={fontSize}
      maxLines={2}
      anchor="middle"
      breakLongWords
      normalizeWhitespace
      color={color}
    />
  );
}
