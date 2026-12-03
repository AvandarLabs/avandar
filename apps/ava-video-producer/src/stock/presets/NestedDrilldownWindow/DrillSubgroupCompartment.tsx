import { LiteralDataText } from "../../primitives/LiteralDataText/LiteralDataText";
import { StockRect } from "../../primitives/StockRect";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  group: string;
  index: number;
  opacity: number;
};

/** Renders one checked temporary subgroup compartment frame and label. */
export function DrillSubgroupCompartment({
  group,
  index,
  opacity,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const slot = useStockRawTextSlot(`subgroups.${index}.label`);
  return (
    <g opacity={opacity}>
      <StockRect
        x={44 + index * 292}
        y={294}
        width={284}
        height={266}
        fill="none"
        stroke={tokens.color.line}
      />
      <LiteralDataText
        slotContext={slot}
        value={group}
        x={56 + index * 292}
        y={310}
      />
    </g>
  );
}
