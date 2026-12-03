import { useStockRawTextSlot } from "../../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GeospatialRawText } from "../../geospatial/GeospatialRawText";
import type { ReactNode } from "react";

type Props = {
  slotId: "ruler.start" | "ruler.end";
  x: number;
  anchor?: "end";
  children: ReactNode;
};

/** The ruler's value at one end. */
export function RulerEndLabel({
  slotId,
  x,
  anchor,
  children,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const slot = useStockRawTextSlot(slotId);
  return (
    <GeospatialRawText slot={slot} fill={tokens.color.textMuted}>
      <text
        x={x}
        y={480}
        textAnchor={anchor}
        fill={tokens.color.textMuted}
        fontFamily={tokens.text.graphic.data.fontFamily}
        fontWeight={tokens.text.graphic.data.fontWeight}
        fontSize={tokens.text.graphic.data.fontSize}
      >
        {children}
      </text>
    </GeospatialRawText>
  );
}
