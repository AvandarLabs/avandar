import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

/** The type scale step of the zero sample's value. */
const ZERO_VALUE_SIZE = "md";

/** Paints the zero sample inside the ZeroCountLegend square. */
export function ZeroSampleValue({
  strokeWidth,
}: Readonly<{ strokeWidth: number }>): ReactNode {
  const body = GraphicThemeHooks.useGraphicTokens().text.graphic.body;
  const zeroValueSize = GraphicThemeHooks.useGraphicFontSize(ZERO_VALUE_SIZE);
  return (
    <MeasuredSvgText
      role="body"
      fit={{
        slotId: "zero.sample",
        fieldPath: ["labels", "zero"],
        container: {
          left: 450,
          top: 118,
          width: 32,
          height: 34,
          radius: 0,
          stroke: strokeWidth / 2,
        },
      }}
    >
      <text
        data-zero-value={0}
        x={466}
        y={141}
        fontFamily={body.fontFamily}
        fontSize={zeroValueSize}
        fontWeight={body.fontWeight}
        textAnchor="middle"
        fill={body.color}
      >
        0
      </text>
    </MeasuredSvgText>
  );
}
