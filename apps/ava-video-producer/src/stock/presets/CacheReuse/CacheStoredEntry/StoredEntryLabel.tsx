import { useContext } from "react";
import { FitText } from "../../../primitives/FitText/FitText";
import { LiteralDataText } from "../../../primitives/LiteralDataText/LiteralDataText";
import { StockTextSlotsContext } from "../../../primitives/StockTextSlotsContext";
import { useStockRawTextSlot } from "../../../primitives/useStockRawTextSlot";
import { getCheckedCacheWrappedSlot } from "../CacheReuseTextGeometry";
import { type Props as CacheStoredEntrySharedProps } from "./CacheStoredEntryShared.types";
import type { ReactNode } from "react";

type Props = Pick<CacheStoredEntrySharedProps, "input" | "accent">;

/** The entry's key over the label of the result it holds. */
export function StoredEntryLabel({
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const keySlot = useStockRawTextSlot("request.key.stored");
  const labelSlot = getCheckedCacheWrappedSlot(
    useContext(StockTextSlotsContext),
    "result.label.stored",
  );
  return (
    <>
      <LiteralDataText
        value={input.request.key}
        x={430}
        y={245}
        color={accent}
        slotContext={keySlot}
      />
      <FitText
        text={input.result.label}
        x={430}
        y={275}
        width={450}
        fontSize={16}
        maxLines={2}
        normalizeWhitespace
        breakLongWords
        slotContext={labelSlot}
      />
    </>
  );
}
