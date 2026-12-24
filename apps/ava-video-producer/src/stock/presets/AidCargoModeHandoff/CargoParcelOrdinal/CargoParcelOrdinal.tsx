import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

/** The largest number that stays in its parcel and off the symbol there. */
const LARGEST = 25.5;

type Props = {
  /** Which parcel it is, from 0. */
  index: number;
  container: TextFitContainer;
  /** Where the parcel is. */
  offset: { x: number; y: number };
};

/**
 * The number on a parcel. In a font with measured letters, a size that does
 * not fit the parcel is refused. Classic has no such measure, so there the
 * number stops growing where the parcel is full.
 */
export function CargoParcelOrdinal({
  index,
  container,
  offset,
}: Readonly<Props>): ReactNode {
  const { text, color } = GraphicThemeHooks.useGraphicTokens();
  const { fontFamily, fontWeight, fontSize, fontId } = text.graphic.value;
  return (
    <MeasuredSvgText
      role="value"
      offset={offset}
      fit={{
        slotId: `parcels.${index}.ordinal`,
        fieldPath: ["parcels", index],
        container,
      }}
    >
      <text
        x={6}
        y={10}
        fontFamily={fontFamily}
        fontWeight={fontWeight}
        fontSize={fontId === "arial" ? Math.min(fontSize, LARGEST) : fontSize}
        fill={color.text}
        textAnchor="middle"
      >
        {index + 1}
      </text>
    </MeasuredSvgText>
  );
}
