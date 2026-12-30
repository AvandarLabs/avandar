import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { MeasuredSvgTextFit } from "../../graphics-common/MeasuredSvgText";
import type { ReactNode } from "react";

type Props = {
  x: number;
  y: number;
  fontSize: number;
  anchor?: "end";
  fit: MeasuredSvgTextFit;
  children: string | number;
};

/** One number of the picture. All of them look the same. */
export function RevenueNumber({
  x,
  y,
  fontSize,
  anchor,
  fit,
  children,
}: Readonly<Props>): ReactNode {
  const { color, text } = GraphicThemeHooks.useGraphicTokens();
  const { fontFamily, fontWeight } = text.graphic.data;
  return (
    <MeasuredSvgText role="data" fit={fit}>
      <text
        x={x}
        y={y}
        textAnchor={anchor}
        fill={color.text}
        fontFamily={fontFamily}
        fontWeight={fontWeight}
        fontSize={fontSize}
      >
        {children}
      </text>
    </MeasuredSvgText>
  );
}
