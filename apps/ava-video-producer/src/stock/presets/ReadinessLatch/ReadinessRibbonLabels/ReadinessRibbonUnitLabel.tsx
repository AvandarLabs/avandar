import { FitText } from "../../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import type { ReactNode } from "react";

type Props = {
  index: number;
  unit: {
    text: string;
    x: number;
    y: number;
    width: number;
    maxLines: number;
  };
};

/** Paints one checked participant work-unit label beside its work quantity. */
export function ReadinessRibbonUnitLabel({
  index,
  unit,
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(`participants.${index}.unitLabel`);
  return (
    <FitText
      slotContext={slot}
      fontSize={12}
      breakLongWords
      normalizeWhitespace
      {...unit}
    />
  );
}
