import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint";
import { withContainer } from "../../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCargoOrdinalFit, getCargoRawSlot } from "../cargoTextFitHelpers";
import { GenericCargoRawText } from "../GenericCargoRawText";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { SingleLineTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  parcelIndex: number;
};

/** The ordinal's numeral, narrowed to the inside of the parcel's box. */
function _getOrdinalSlot({
  theme,
  parcelIndex,
}: Readonly<{
  theme: ResolvedVideoTheme;
  parcelIndex: number;
}>): SingleLineTextSlot {
  const fit = getCargoOrdinalFit({ theme, parcelIndex });
  const base = getCargoRawSlot({
    theme,
    slotId: fit.slotId,
    fieldPath: fit.fieldPath,
    roleName: "value",
    text: String(parcelIndex + 1),
    x: 6,
    y: 10,
    anchor: "middle",
  });
  return withContainer({ slot: base, container: fit.container });
}

/** Renders the parcel's number inside its box, in the parcel's coordinates. */
export function CargoParcelOrdinal({
  tokens,
  parcelIndex,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const slot = _getOrdinalSlot({ theme, parcelIndex });
  const measured = measureSlotForPaint({ collector, slot });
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
