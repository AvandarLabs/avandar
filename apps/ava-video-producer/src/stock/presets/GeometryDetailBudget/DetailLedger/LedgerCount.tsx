import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GeospatialRawText } from "../../geospatial/GeospatialRawText";
import { getGeospatialRawTextSlot } from "../../geospatial/geospatialTextSlots";
import { useDetailTextSlots } from "../DetailTextSlotsContext";
import type { ReactNode } from "react";

type Props = {
  y: number;
  slotId: string;
  count: number;
  "data-kept-count"?: number;
  "data-removed-count"?: number;
};
/** One right-aligned count in the ledger, carrying its own data attribute. */
export function LedgerCount({
  y,
  slotId,
  count: detailCount,
  ...dataAttributes
}: Readonly<Props>): ReactNode {
  const slot = {
    ...getGeospatialRawTextSlot(useDetailTextSlots(), slotId),
    text: String(detailCount),
  };
  const { text } = GraphicThemeHooks.useGraphicTokens();
  const figure = text.graphic.question;
  return (
    <GeospatialRawText slot={slot}>
      <text
        {...dataAttributes}
        x={slot.x}
        y={y}
        fontSize={figure.fontSize}
        fontWeight={figure.fontWeight}
        fill={figure.color}
        textAnchor="end"
      >
        {detailCount}
      </text>
    </GeospatialRawText>
  );
}
