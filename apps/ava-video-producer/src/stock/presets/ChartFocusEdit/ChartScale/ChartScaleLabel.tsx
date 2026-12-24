import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  value: number;
  x: number;
  anchor: "start" | "end";
  /** The type size that both ends of the scale have room for. */
  size: number;
};

/** Paints one endpoint of the chart's authored axis range. */
export function ChartScaleLabel({
  value,
  x,
  anchor,
  size,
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
        fontSize={size}
        fontFamily={valueStyle.fontFamily}
        fontWeight={valueStyle.fontWeight}
        textAnchor={anchor}
      >
        {value}
      </text>
    </MeasuredSvgText>
  );
}
