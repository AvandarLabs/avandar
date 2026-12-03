import { LiteralDataText } from "../../../primitives/LiteralDataText/LiteralDataText";
import { StockRect } from "../../../primitives/StockRect";
import { useStockRawTextSlot } from "../../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PANEL_CORNER } from "../cacheReuseShape";
import { OriginText } from "./OriginText";
import type { Input } from "../CacheReuse.schema";
import type { ReactNode } from "react";

type Props = { input: Input; accent: string; originActive: number };
/** The distant source holds the supplied result and lights only on a miss. */
export function CacheOrigin(props: Readonly<Props>): ReactNode {
  const { input, accent, originActive } = props;
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const valueSlot = useStockRawTextSlot("result.value.origin");
  const strokeOpacity =
    atomic.opacity["20"] + originActive * (1 - atomic.opacity["20"]);
  return (
    <g>
      <StockRect
        data-origin-panel="true"
        x={410}
        y={365}
        width={510}
        height={130}
        rx={scales.corner(PANEL_CORNER)}
        fill={tokens.color.surface}
        stroke={accent}
        strokeWidth={scales.stroke(tokens.stroke.default)}
        strokeOpacity={strokeOpacity}
      />
      <OriginText
        slotId="systemLabels.origin"
        text={input.systemLabels.origin}
        y={393}
        size={18}
        lines={2}
      />
      <OriginText
        slotId="result.label.origin"
        text={input.result.label}
        y={440}
        size={16}
        lines={1}
      />
      <LiteralDataText
        value={input.result.value}
        x={430}
        y={480}
        slotContext={valueSlot}
      />
    </g>
  );
}
