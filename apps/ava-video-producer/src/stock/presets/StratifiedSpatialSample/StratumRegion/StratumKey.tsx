import { useStockRawTextSlot } from "../../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GeospatialRawText } from "../../geospatial/GeospatialRawText";
import type { ReactNode } from "react";

type Props = { index: number; color: string };

/** The stratum's number at the head of its caption. */
export function StratumKey({ index, color }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const slot = useStockRawTextSlot(`strata.${index}.key`);
  return (
    <GeospatialRawText slot={slot} fill={color}>
      <text
        x={40 + index * 230}
        y={88}
        fill={color}
        fontSize={tokens.text.graphic.data.fontSize}
        fontFamily={tokens.text.graphic.data.fontFamily}
        fontWeight={tokens.text.graphic.data.fontWeight}
      >
        {index + 1}
      </text>
    </GeospatialRawText>
  );
}
