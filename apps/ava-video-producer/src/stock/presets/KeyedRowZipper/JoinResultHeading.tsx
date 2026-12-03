import { FitText } from "../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { ReactNode } from "react";

type Props = {
  text: string;
};

/** Renders the checked joined-records heading after source headings exit. */
export function JoinResultHeading({ text }: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot("labels.result");
  return (
    <FitText
      slotContext={slot}
      text={text}
      x={44}
      y={125}
      width={872}
      fontSize={18}
      maxLines={1}
      breakLongWords
      normalizeWhitespace
    />
  );
}
