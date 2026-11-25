import { FitText } from "../../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import type { ReactNode } from "react";

type Props = {
  text: string;
  opacity: number;
};

/** Renders the checked detail-section heading once parent selection opens. */
export function DrillDetailHeading({
  text,
  opacity,
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot("labels.detail");
  return (
    <g opacity={opacity}>
      <FitText
        slotContext={slot}
        text={text}
        x={44}
        y={270}
        width={420}
        fontSize={14}
        maxLines={2}
        breakLongWords
        normalizeWhitespace
      />
    </g>
  );
}
