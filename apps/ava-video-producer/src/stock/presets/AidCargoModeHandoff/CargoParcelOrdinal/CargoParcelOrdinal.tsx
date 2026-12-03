import { withContainer } from "../../../textFit/getSlotFromFitHint";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint";
import { useTextFitCollector } from "../../../textFit/TextFitCollectorContext";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GenericCargoRawText } from "../GenericCargoRawText";
import { getCargoOrdinalFit, getCargoRawSlot } from "../getCargoTextFit";
import type { ReactNode } from "react";

type Props = {
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  parcelIndex: number;
};

/** Renders the parcel's number inside its box, in the parcel's coordinates. */
export function CargoParcelOrdinal(props: Readonly<Props>): ReactNode {
  const { tokens, parcelIndex } = props;
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const fit = getCargoOrdinalFit(theme, parcelIndex);
  const base = getCargoRawSlot({
    theme,
    slotId: fit.slotId ?? "ordinal",
    fieldPath: fit.fieldPath ?? [],
    roleName: "value",
    text: String(parcelIndex + 1),
    x: 6,
    y: 10,
    anchor: "middle",
  });
  const slot = withContainer(base, fit.container!);
  const measured = measureSlotForPaint(collector, slot);
  if (!measured) {
    return null;
  }
  if (measured.profile === "generic") {
    return (
      <GenericCargoRawText
        slot={slot}
        fill={tokens.color.text}
        style={measured.style}
        run={measured.layout.lines[0]?.run}
      />
    );
  }
  return (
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
  );
}
