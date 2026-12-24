import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { getTotalRooms, Total } from "./getTotalRooms";
import type { ReactNode } from "react";

type Props = {
  field: Total["field"];
  rooms: ReturnType<typeof getTotalRooms>;
  x: number;
  types: Record<"count" | "word", RoomyType>;
};

/** A sum over all squares, with the word for what it counts. */
export function OverallTotal({
  field,
  rooms,
  x,
  types,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      <RoomyLabel
        {...rooms.count}
        x={x}
        type={types.count}
        fit={{ slotId: `totals.${field}`, fieldPath: ["cells"] }}
      />
      <RoomyLabel
        {...rooms.word}
        x={x}
        type={types.word}
        fit={{ slotId: `copy.${field}`, fieldPath: ["copy", field] }}
      />
    </g>
  );
}
