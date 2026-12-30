import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { DAY_KEY } from "../clusterPlaces.constants";
import { GrowingLabel } from "../GrowingLabel";
import { DayRing } from "./DayRing";
import type { ReactNode } from "react";

type Props = {
  name: string;
  /** The place of the day in the list. */
  index: number;
};

/** From the middle of the ring to the baselines of the name. */
const NAME = { y: -4, restY: 4 };

/** The ring under the map, with the name that stands under its column too. */
export function DayKey({ name, index }: Readonly<Props>): ReactNode {
  const { signX, y, nameX, nameWidth, bottom } = DAY_KEY;
  const room = {
    ...{ text: name, width: nameWidth, bottom },
    maxLines: 2,
    y: y + NAME.y,
  };
  const type = useRoomyType({ step: "3xs", rooms: [room] });
  return (
    <g data-focus-key>
      <DayRing x={signX} y={y} />
      <GrowingLabel
        {...{ ...room, type }}
        x={nameX}
        restY={y + NAME.restY}
        grows="both"
        fit={{
          slotId: `timeBins.${index}.key`,
          fieldPath: ["timeBins", index, "label"],
        }}
      />
    </g>
  );
}
