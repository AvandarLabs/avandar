import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useCargoGrounds } from "../cargoLook/useCargoGrounds";
import { useNumberColor } from "../cargoLook/useNumberColor";
import type { ReactNode } from "react";

type Props = {
  /** Which parcel it is, from 0. */
  index: number;
  /** The baseline it shares with the name of the parcel. */
  y: number;
  fontSize: number;
  accent: string;
};

/** The number of a parcel in front of its name. */
export function ParcelLegendNumber({
  index,
  y,
  fontSize,
  accent,
}: Readonly<Props>): ReactNode {
  const { secondary } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const { fontFamily, fontWeight } = secondary;
  const grounds = useCargoGrounds();
  const fill = useNumberColor({ color: accent, grounds });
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
        y={y}
        fill={fill}
        fontFamily={fontFamily}
        fontWeight={fontWeight}
        fontSize={fontSize}
      >
        {index + 1}
      </text>
    </MeasuredSvgText>
  );
}
