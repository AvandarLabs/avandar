import { GeospatialLabels } from "../geospatial/GeospatialLabels";
import { getGeospatialTextSlot } from "../geospatial/geospatialTextSlots";
import { useClassTextSlots } from "./ClassTextSlotsContext";
import type { ReactNode } from "react";

type Props = { slotId: string; color: string };
/** A colored range has an explicit final-inclusive endpoint. */
export function ClassRange({ slotId, color }: Readonly<Props>): ReactNode {
  const slots = useClassTextSlots();
  const slot = getGeospatialTextSlot(slots, slotId);
  return (
    <g>
      <rect
        x={slot.x - 20}
        y={slot.y - 10}
        width={10}
        height={10}
        fill={color}
      />
      <GeospatialLabels slots={slots} ids={[slotId]} />
    </g>
  );
}
