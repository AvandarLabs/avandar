import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GeospatialRawText } from "../geospatial/GeospatialRawText";
import type { Input } from "./ChartFocusEdit.schema";
import type { ReactNode } from "react";

type Props = {
  category: Input["categories"][number];
  index: number;
  y: number;
};

/** Paints an optional right-aligned numeric value through a checked slot. */
export function CategoryValueLabel({
  category,
  index,
  y,
}: Readonly<Props>): ReactNode {
  const valueStyle = GraphicThemeHooks.useGraphicTokens().text.graphic.value;
  const slot = useStockRawTextSlot(`categories.${index}.value`);
  return (
    <GeospatialRawText slot={slot} fill={valueStyle.color}>
      <text
        data-value-label={category.id}
        x={884}
        y={y + 15}
        fill={valueStyle.color}
        fontSize={valueStyle.fontSize}
        fontFamily={valueStyle.fontFamily}
        fontWeight={valueStyle.fontWeight}
        textAnchor="end"
      >
        {category.value}
      </text>
    </GeospatialRawText>
  );
}
