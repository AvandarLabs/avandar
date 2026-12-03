import { GeospatialRawText } from "../../geospatial/GeospatialRawText";
import { getGeospatialRawTextSlot } from "../../geospatial/geospatialTextSlots";
import { useTriageTextSlots } from "../TriageTextSlotsContext";
import type { Props as CoordinateRowSourceProps } from "./CoordinateRowSourceShared.types";
import type { ReactNode } from "react";

type Props = Pick<CoordinateRowSourceProps, "row">;

/** Renders the plotted key reference label for CoordinateRowSource. */
export function RowReference({ row }: Readonly<Props>): ReactNode {
  const slots = useTriageTextSlots();
  const slot = getGeospatialRawTextSlot(slots, `rows.${row.index}.reference`);
  const data = slot.role;
  return (
    <GeospatialRawText slot={slot}>
      <text
        data-plotted-key-reference={row.representativeIndex + 1}
        x={slot.x}
        y={slot.y}
        fontFamily={data.fontFamily}
        fontWeight={data.fontWeight}
        fontSize={data.fontSize}
        fill={data.color}
      >
        {slot.text}
      </text>
    </GeospatialRawText>
  );
}
