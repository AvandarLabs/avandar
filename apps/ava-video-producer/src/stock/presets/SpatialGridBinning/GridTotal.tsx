import { Text } from "../../graphics-common/Text";
import { getGeospatialRawTextSlot } from "../geospatial/geospatialTextSlots";
import { useGridTextSlots } from "./GridTextSlotsContext";
import type { ReactNode } from "react";

type Props = { count: number };
/** Paints the supplied total at its checked body-role anchor. */
export function GridTotal({ count }: Readonly<Props>): ReactNode {
  const slot = getGeospatialRawTextSlot(useGridTextSlots(), "points.total");
  return (
    <Text x={slot.x} y={slot.y} anchor="end" slotContext={slot}>
      {count}
    </Text>
  );
}
