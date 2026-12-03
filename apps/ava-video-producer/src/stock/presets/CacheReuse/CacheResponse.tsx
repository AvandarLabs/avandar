import { useContext } from "react";
import { FitText } from "../../primitives/FitText/FitText";
import { LiteralDataText } from "../../primitives/LiteralDataText/LiteralDataText";
import { SketchedShape } from "../../primitives/SketchedShape";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCheckedCacheWrappedSlot } from "./CacheReuseTextGeometry";
import type { Input } from "./CacheReuse.schema";
import type { ReactNode } from "react";

type Props = { input: Input; opacity: number };
/** The requester retains the exact delivered result during the next lookup. */
export function CacheResponse({ input, opacity }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const labelSlot = getCheckedCacheWrappedSlot(
    useContext(StockTextSlotsContext),
    "result.label.response",
  );
  const valueSlot = useStockRawTextSlot("result.value.response");
  return (
    <g
      data-response-key={input.request.key}
      data-response-value={input.result.value}
      opacity={opacity}
    >
      <SketchedShape
        shape={{ kind: "path", d: "M40 520 H920" }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.line}
      />
      <FitText
        text={input.result.label}
        x={40}
        y={545}
        width={400}
        fontSize={16}
        maxLines={2}
        normalizeWhitespace
        breakLongWords
        slotContext={labelSlot}
      />
      <LiteralDataText
        value={input.result.value}
        x={500}
        y={560}
        slotContext={valueSlot}
      />
    </g>
  );
}
