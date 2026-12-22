import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  parcelIndex: number;
  container: TextFitContainer;
  offset: { x: number; y: number };
};

/** Renders the value label with authored geometry. */
export function CargoParcelOrdinal({
  tokens,
  parcelIndex,
  container,
  offset,
}: Readonly<Props>): ReactNode {
  return (
    <MeasuredSvgText
      role="value"
      offset={offset}
      fit={{
        slotId: `parcels.${parcelIndex}.ordinal`,
        fieldPath: ["parcels", parcelIndex],
        container,
      }}
    >
      <text
        x={6}
        y={10}
        fontFamily={tokens.text.graphic.value.fontFamily}
        fontWeight={tokens.text.graphic.value.fontWeight}
        fontSize={tokens.text.graphic.value.fontSize}
        fill={tokens.color.text}
        textAnchor="middle"
      >
        {parcelIndex + 1}
      </text>
    </MeasuredSvgText>
  );
}
