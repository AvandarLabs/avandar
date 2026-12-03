import { FitText } from "../../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import type { Input } from "../KeyedRowZipper.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
};

/** Renders the right source and key headings in authored paint order. */
export function RightSourceAndKeyHeadings({
  input,
}: Readonly<Props>): ReactNode {
  const rightSlot = useStockWrappedTextSlot("labels.right");
  const keySlot = useStockWrappedTextSlot("labels.key");
  return (
    <>
      <FitText
        slotContext={rightSlot}
        text={input.labels.right}
        x={500}
        y={110}
        width={390}
        fontSize={14}
        maxLines={2}
        breakLongWords
        normalizeWhitespace
      />
      <FitText
        slotContext={keySlot}
        text={input.labels.key}
        x={480}
        y={140}
        width={410}
        fontSize={12}
        maxLines={1}
        anchor="middle"
        breakLongWords
        normalizeWhitespace
      />
    </>
  );
}
