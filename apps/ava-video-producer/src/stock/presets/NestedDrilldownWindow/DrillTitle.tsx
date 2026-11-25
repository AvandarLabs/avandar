import { FitText } from "../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { ReactNode } from "react";

type Props = {
  text: string;
};

/** Renders the checked drilldown title heading inside the slot provider. */
export function DrillTitle({ text }: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot("labels.title");
  return (
    <FitText
      slotContext={slot}
      text={text}
      x={44}
      y={50}
      width={872}
      fontSize={24}
      maxLines={2}
      breakLongWords
      normalizeWhitespace
    />
  );
}
