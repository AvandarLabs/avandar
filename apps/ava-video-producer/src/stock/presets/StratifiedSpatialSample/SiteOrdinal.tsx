import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = { index: number; railY: number; radius: number };

/** Measures and paints the number in the SiteKey roster badge. */
export function SiteOrdinal({
  index,
  railY,
  radius,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const data = tokens.text.graphic.data;
  const typography = {
    fontSize: data.fontSize,
    fontFamily: data.fontFamily,
    fontWeight: data.fontWeight,
  };
  return (
    <MeasuredSvgText
      role="data"
      fit={{
        slotId: `sites.${index}.key`,
        fieldPath: ["sites", index],
        container: {
          left: 638 - radius,
          top: railY - radius,
          width: 2 * radius,
          height: 2 * radius,
          radius,
          stroke: 0.5,
        },
      }}
    >
      <text
        x={638}
        y={railY + 4}
        fill={tokens.color.text}
        {...typography}
        textAnchor="middle"
      >
        {index + 1}
      </text>
    </MeasuredSvgText>
  );
}
