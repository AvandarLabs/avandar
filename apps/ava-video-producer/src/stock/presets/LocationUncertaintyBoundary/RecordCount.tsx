import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { getCountRooms } from "./getCountRooms";
import type { ReactNode } from "react";

type Props = {
  field: "definite" | "unresolved" | "total";
  count: number;
  rooms: ReturnType<typeof getCountRooms>;
  x: number;
  types: Record<"count" | "word", RoomyType>;
};

/** A count of records with the words that say which ones it counts. */
export function RecordCount({
  field,
  count,
  rooms,
  x,
  types,
}: Readonly<Props>): ReactNode {
  return (
    <g data-count={count}>
      <RoomyLabel
        {...rooms.count}
        x={x}
        type={types.count}
        fit={{ slotId: `totals.${field}`, fieldPath: ["locations"] }}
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
