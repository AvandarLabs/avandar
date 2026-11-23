import { LiteralDataText } from "../../primitives/LiteralDataText/LiteralDataText";
import { GeospatialLabels } from "../geospatial/GeospatialLabels";
import { getGeospatialRawTextSlot } from "../geospatial/geospatialTextSlots";
import { useClusterTextSlots } from "./ClusterTextSlotsContext";
import type { Input } from "./MapClusterUnfold.schema";
import type { ReactNode } from "react";

type Props = { input: Input };
/** Each keyed source identity remains listed through coincident grouping. */
export function PointRoster({ input }: Readonly<Props>): ReactNode {
  const slots = useClusterTextSlots();
  return (
    <g>
      {input.points.map((point, index) => {
        return (
          <g key={point.id} data-roster-point={point.id}>
            <GeospatialLabels slots={slots} ids={[`points.${index}.label`]} />
            {input.showMemberIds ? (
              <PointId
                slot={getGeospatialRawTextSlot(slots, `points.${index}.id`)}
              />
            ) : undefined}
          </g>
        );
      })}
    </g>
  );
}

function PointId({
  slot,
}: Readonly<{ slot: ReturnType<typeof getGeospatialRawTextSlot> }>): ReactNode {
  return (
    <LiteralDataText
      value={slot.text}
      x={slot.x}
      y={slot.y}
      slotContext={slot}
    />
  );
}
