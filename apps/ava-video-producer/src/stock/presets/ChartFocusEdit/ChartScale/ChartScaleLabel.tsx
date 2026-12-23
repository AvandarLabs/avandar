import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = { value: number; x: number; anchor: "start" | "end" };

/** Paints one endpoint of the chart's authored axis range. */
export function ChartScaleLabel({
  value,
  x,
  anchor,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const valueStyle = tokens.text.graphic.value;
  return (
    <MeasuredSvgText
      role="value"
      fit={{
        slotId: anchor === "end" ? "scale.max" : "scale.min",
        fieldPath: ["axisMaximum"],
      }}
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
    </MeasuredSvgText>
  );
}
