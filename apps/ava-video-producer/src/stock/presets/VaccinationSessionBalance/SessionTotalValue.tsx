import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  field: "units" | "recipients";
  x: number;
  y: number;
  value: number | string;
};

/** Paints session totals with their unbounded Classic SVG text. */
export function SessionTotalValue({
  slotId,
  field,
  x,
  y,
  value,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const fontSize = GraphicThemeHooks.useGraphicFontSize("28");
  const data = tokens.text.graphic.data;
  return (
    <MeasuredSvgText role="data" fit={{ slotId, fieldPath: [field] }}>
      <text
        x={x}
        y={y}
        fill={tokens.color.text}
        fontSize={fontSize}
        fontWeight={data.fontWeight}
        fontFamily={data.fontFamily}
      >
        {value}
      </text>
    </MeasuredSvgText>
  );
}
