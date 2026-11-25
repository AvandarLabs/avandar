import { FitText } from "../../primitives/FitText/FitText";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GeospatialRawText } from "../geospatial/GeospatialRawText";
import type { Input } from "./ExpiringLease.schema";
import type { ReactNode } from "react";

type Props = {
  lifetime: Input["lifetime"];
};

/** Paints checked lifetime count and unit labels for `LeaseCaptions`. */
export function LeaseLifetimeCaption({ lifetime }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const valueStyle = tokens.text.graphic.value;
  const valueSlot = useStockRawTextSlot("lifetime.value");
  const unitSlot = useStockWrappedTextSlot("lifetime.unit");
  return (
    <g>
      <GeospatialRawText slot={valueSlot} fill={tokens.color.textMuted}>
        <text
          x={52}
          y={151}
          fontSize={valueStyle.fontSize}
          fill={tokens.color.textMuted}
          fontFamily={valueStyle.fontFamily}
          fontWeight={valueStyle.fontWeight}
        >
          {lifetime.value}
        </text>
      </GeospatialRawText>
      <FitText
        slotContext={unitSlot}
        text={lifetime.unit}
        x={86}
        y={151}
        width={400}
        fontSize={14}
        maxLines={2}
        breakLongWords
        normalizeWhitespace
      />
    </g>
  );
}
