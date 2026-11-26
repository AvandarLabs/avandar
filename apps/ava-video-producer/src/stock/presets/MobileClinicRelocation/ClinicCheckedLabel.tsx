import { FitText } from "../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
  breakLongWords?: boolean;
};

/** Renders one checked wrapped label slot inside `MobileClinicRelocation`. */
export function ClinicCheckedLabel({
  slotId,
  text,
  x,
  y,
  width,
  fontSize,
  maxLines,
  breakLongWords = true,
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(slotId);
  return (
    <FitText
      text={text}
      x={x}
      y={y}
      width={width}
      fontSize={fontSize}
      maxLines={maxLines}
      breakLongWords={breakLongWords}
      normalizeWhitespace
      slotContext={slot}
    />
  );
}
