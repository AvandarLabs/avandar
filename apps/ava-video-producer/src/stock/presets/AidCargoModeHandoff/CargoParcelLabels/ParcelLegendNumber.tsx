import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  index: number;
  accent: string;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
};

/** The number badge that labels a parcel with its one-based position. */
export function ParcelLegendNumber({
  index,
  accent,
  tokens,
}: Readonly<Props>): ReactNode {
  return (
    <MeasuredSvgText
      role="secondary"
      fit={{
        slotId: `parcels.${index}.legendOrdinal`,
        fieldPath: ["parcels", index],
      }}
    >
      <text
        x={40 + index * 230}
        y={505}
        fill={accent}
        fontFamily={tokens.text.graphic.secondary.fontFamily}
        fontWeight={tokens.text.graphic.secondary.fontWeight}
        fontSize={tokens.text.graphic.secondary.fontSize}
      >
        {index + 1}
      </text>
    </MeasuredSvgText>
  );
}
