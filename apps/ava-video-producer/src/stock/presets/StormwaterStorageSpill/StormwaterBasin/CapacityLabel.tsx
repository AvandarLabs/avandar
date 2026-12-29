import { LabelStack } from "../StormwaterLabel/LabelStack";
import { getSidedX, STORMWATER_PLACES } from "../stormwaterPlaces.constants";
import type { StormwaterType } from "../StormwaterLabel/useStormwaterType";
import type { Input } from "../StormwaterStorageSpill.schema";
import type { ReactNode } from "react";

type Props = { input: Input; crestY: number; type: StormwaterType };

const { capacityLabel } = STORMWATER_PLACES;

/** The name and the amount of the capacity, at the end of its rule. */
export function CapacityLabel({
  input: { copy, detentionCapacityM3, overflowSide: side },
  crestY,
  type,
}: Readonly<Props>): ReactNode {
  return (
    <LabelStack
      {...capacityLabel}
      x={getSidedX({ x: capacityLabel.x, side })}
      anchor={side === "left" ? "start" : "end"}
      middle={crestY}
      labels={[
        {
          text: copy.capacity,
          fontSize: type.name,
          maxLines: 4,
          height: 72,
          fit: { slotId: "copy.capacity", fieldPath: ["copy", "capacity"] },
        },
        {
          text: `${detentionCapacityM3} ${copy.unit}`,
          fontSize: type.amount,
          maxLines: 3,
          height: 58,
          fit: {
            slotId: "detentionCapacityM3",
            fieldPath: ["detentionCapacityM3"],
          },
        },
      ]}
    />
  );
}
