import { LiteralDataText } from "../../primitives/LiteralDataText/LiteralDataText";
import { StockRect } from "../../primitives/StockRect";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { translateRawJoinSlot } from "./KeyedRowZipperTextGeometry";
import type { ReactNode } from "react";

type Props = {
  value: string;
  x: number;
  y: number;
  side: "left" | "right";
  index: number;
  accent: string;
};

/** Key cells face one another and share the result seam when closed. */
export function JoinKeyCell({
  value,
  x,
  y,
  side,
  index,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const left = side === "left" ? x + 260 : x;
  const slot = useStockRawTextSlot(`${side}Rows.${index}.key`);
  const translated = translateRawJoinSlot(slot, left + 12, y + 14);
  return (
    <g>
      <StockRect
        data-key-cell={side}
        x={left}
        y={y}
        width={156}
        height={22}
        fill={accent}
        fillOpacity={scales.wash(tokens.alpha.wash)}
      />
      <LiteralDataText
        slotContext={translated}
        value={value}
        x={left + 12}
        y={y + 14}
        color={accent}
      />
    </g>
  );
}
