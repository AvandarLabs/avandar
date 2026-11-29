import { GeospatialLabels } from "../../geospatial/GeospatialLabels";
import { useClassTextSlots } from "../ClassTextSlotsContext";
import { getClassZonePositionFromIndex } from "../getClassGeometry";
import type { ReactNode } from "react";

type Props = { index: number; x: number; y: number };

/** Applies the tile pose after its intrinsic label layout is fixed. */
export function ZoneLabels({ index, x, y }: Readonly<Props>): ReactNode {
  const origin = getClassZonePositionFromIndex(index);
  const dx = x - origin.x,
    dy = y - origin.y;
  const slots = useClassTextSlots().map((slot) => {
    if (!slot.slotId.startsWith(`zones.${index}.`)) {
      return slot;
    }
    return {
      ...slot,
      x: slot.x + dx,
      y: slot.y + dy,
      availableBounds: slot.availableBounds
        ? {
            ...slot.availableBounds,
            x: slot.availableBounds.x + dx,
            y: slot.availableBounds.y + dy,
          }
        : undefined,
    };
  });
  return (
    <GeospatialLabels
      slots={slots}
      ids={[`zones.${index}.label`, `zones.${index}.value`]}
    />
  );
}
