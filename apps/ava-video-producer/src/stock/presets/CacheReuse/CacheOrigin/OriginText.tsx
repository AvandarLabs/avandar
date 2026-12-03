import { useContext } from "react";
import { FitText } from "../../../primitives/FitText/FitText";
import { StockTextSlotsContext } from "../../../primitives/StockTextSlotsContext";
import { getCheckedCacheWrappedSlot } from "../CacheReuseTextGeometry";
import type { ComponentProps, ReactNode } from "react";

type Props = {
  slotId: "systemLabels.origin" | "result.label.origin";
  text: string;
  y: number;
  size: ComponentProps<typeof FitText>["fontSize"];
  lines: number;
};
/** One fitted line of text inside the origin panel. */
export function OriginText({
  slotId,
  text,
  y,
  size,
  lines,
}: Readonly<Props>): ReactNode {
  const slotContext = getCheckedCacheWrappedSlot(
    useContext(StockTextSlotsContext),
    slotId,
  );
  return (
    <FitText
      text={text}
      x={430}
      y={y}
      width={470}
      fontSize={size}
      maxLines={lines}
      normalizeWhitespace
      breakLongWords
      slotContext={slotContext}
    />
  );
}
