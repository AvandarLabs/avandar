import { useContext } from "react";
import { FitText } from "../../primitives/FitText/FitText";
import { LiteralDataText } from "../../primitives/LiteralDataText/LiteralDataText";
import { StockRect } from "../../primitives/StockRect";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PANEL_CORNER } from "./cacheReuseShape";
import { getCheckedCacheWrappedSlot } from "./CacheReuseTextGeometry";
import type { Input } from "./CacheReuse.schema";
import type { ReactNode } from "react";

type Props = { input: Input; accent: string };
/** A requester keeps the same literal key across both lookups. */
export function CacheRequester({ input, accent }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const requesterSlot = getCheckedCacheWrappedSlot(
    useContext(StockTextSlotsContext),
    "systemLabels.requester",
  );
  const keySlot = useStockRawTextSlot("request.key.requester");
  return (
    <g>
      <StockRect
        x={40}
        y={185}
        width={300}
        height={160}
        rx={scales.corner(PANEL_CORNER)}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
      />
      <FitText
        text={input.systemLabels.requester}
        x={60}
        y={215}
        width={260}
        fontSize={18}
        maxLines={3}
        normalizeWhitespace
        breakLongWords
        slotContext={requesterSlot}
      />
      <LiteralDataText
        value={input.request.key}
        x={60}
        y={320}
        color={accent}
        slotContext={keySlot}
      />
    </g>
  );
}
