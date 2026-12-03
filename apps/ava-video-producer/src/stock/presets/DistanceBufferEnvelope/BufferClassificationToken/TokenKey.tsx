import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GeospatialRawText } from "../../geospatial/GeospatialRawText";
import { getGeospatialRawTextSlot } from "../../geospatial/geospatialTextSlots";
import { useBufferTextSlots } from "../BufferTextSlotsContext";
import type { ReactNode } from "react";

type Props = {
  index: number;
};

/** The token's stable source key, once it has landed in the ledger. */
export function TokenKey({ index }: Readonly<Props>): ReactNode {
  const slot = getGeospatialRawTextSlot(
    useBufferTextSlots(),
    `locations.${index}.key`,
  );
  const { color, text } = GraphicThemeHooks.useGraphicTokens();
  return (
    <GeospatialRawText slot={slot} fill={color.ground}>
      <text
        x={slot.x}
        y={slot.y}
        fontSize={text.graphic.data.fontSize}
        fontWeight={text.graphic.data.fontWeight}
        textAnchor="middle"
        fill={color.ground}
      >
        {index + 1}
      </text>
    </GeospatialRawText>
  );
}
