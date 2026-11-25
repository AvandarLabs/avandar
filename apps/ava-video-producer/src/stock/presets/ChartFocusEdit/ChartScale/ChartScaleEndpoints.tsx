import { useStockRawTextSlot } from "../../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GeospatialRawText } from "../../geospatial/GeospatialRawText";
import type { ReactNode } from "react";

type Props = {
  axisMaximum: number;
};

/** Paints checked zero and maximum scale endpoint labels for `ChartScale`. */
export function ChartScaleEndpoints({
  axisMaximum,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const valueStyle = tokens.text.graphic.value;
  const endpoints = [
    {
      value: 0,
      x: 344,
      slot: useStockRawTextSlot("scale.min"),
      anchor: "start" as const,
    },
    {
      value: axisMaximum,
      x: 744,
      slot: useStockRawTextSlot("scale.max"),
      anchor: "end" as const,
    },
  ];
  return (
    <>
      {endpoints.map(({ value, x, slot, anchor }) => {
        return (
          <GeospatialRawText
            key={slot.slotId}
            slot={slot}
            fill={tokens.color.textMuted}
          >
            <text
              x={x}
              y={555}
              fill={tokens.color.textMuted}
              fontSize={valueStyle.fontSize}
              fontFamily={valueStyle.fontFamily}
              fontWeight={valueStyle.fontWeight}
              textAnchor={anchor}
            >
              {value}
            </text>
          </GeospatialRawText>
        );
      })}
    </>
  );
}
