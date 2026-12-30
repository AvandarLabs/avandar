import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { RoadChip } from "./RoadChip";
import type { NetworkRoad } from "./getNetworkStateFromInput";
import type { ReactNode } from "react";

type Props = {
  road: NetworkRoad;
  /** The letter beside the road. */
  letter: string;
  /** The place of the road in the input. */
  index: number;
  x: number;
  y: number;
  accent: string;
};

/** The cost of a road that only has a letter, by the stops at its ends. */
export function RoadKeyRow({
  road: { ends, minutes },
  letter,
  index,
  x,
  y,
  accent,
}: Readonly<Props>): ReactNode {
  const room = {
    text: `${ends[0] + 1} – ${ends[1] + 1}`,
    width: 60,
    maxLines: 1,
    y: y + 5,
    bottom: y + 10,
  };
  const type = useRoomyType({ step: "xs", rooms: [room] });
  const fieldPath = ["roads", index, "minutes"];
  return (
    <g data-key-row={index}>
      <RoadChip
        {...{ y, accent, x: x + 9, text: letter }}
        fit={{ slotId: `roads.${index}.key`, fieldPath }}
      />
      <RoomyLabel
        {...{ ...room, type, x: x + 30 }}
        fit={{ slotId: `roads.${index}.ends`, fieldPath }}
      />
      <RoadChip
        {...{ y, accent, x: x + 116, text: String(minutes) }}
        fit={{ slotId: `roads.${index}.cost`, fieldPath }}
      />
    </g>
  );
}
