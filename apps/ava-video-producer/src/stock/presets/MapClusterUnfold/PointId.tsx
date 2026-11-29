import { LiteralDataText } from "../../primitives/LiteralDataText/LiteralDataText";
import type { getGeospatialRawTextSlot } from "../geospatial/geospatialTextSlots";
import type { ReactNode } from "react";

type Props = {
  slot: ReturnType<typeof getGeospatialRawTextSlot>;
};

/** Renders one literal member identifier for PointRoster. */
export function PointId({ slot }: Readonly<Props>): ReactNode {
  return (
    <LiteralDataText
      value={slot.text}
      x={slot.x}
      y={slot.y}
      slotContext={slot}
    />
  );
}
