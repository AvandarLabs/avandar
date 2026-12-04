import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCargoRawSlot } from "../cargoTextFitHelpers";
import { GenericCargoRawText } from "../GenericCargoRawText";
import type { ReactNode } from "react";

type Props = {
  index: number;
  accent: string;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
};

/**
 * Renders one parcel legend numeral while keeping Classic SVG attributes
 * byte-identical.
 */
export function CargoParcelLegendOrdinal({
  index,
  accent,
  tokens,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const slot = getCargoRawSlot({
    theme,
    slotId: `parcels.${index}.legendOrdinal`,
    fieldPath: ["parcels", index],
    roleName: "secondary",
    text: String(index + 1),
    x: 40 + index * 230,
    y: 505,
    anchor: "start",
  });
  const measured = measureSlotForPaint({ collector, slot });
  if (!measured) {
    return null;
  }
  if (measured.profile === "generic") {
    return (
      <GenericCargoRawText
        slot={slot}
        fill={accent}
        style={measured.style}
        run={measured.layout.lines[0]?.run}
      />
    );
  }
  return (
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
  );
}
