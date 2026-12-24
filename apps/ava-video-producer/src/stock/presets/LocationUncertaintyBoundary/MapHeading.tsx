import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import type { getHeadingRooms } from "./getHeadingRooms";
import type { ReactNode } from "react";

type Rooms = ReturnType<typeof getHeadingRooms>;
type Props = { rooms: Rooms; field: keyof Rooms; x: number };

const STEPS = {
  context: "md",
  nominal: "xs",
  possible: "xs",
  unit: "3xs",
} as const;

/** One of the headings, in its own room. */
export function MapHeading({ rooms, field, x }: Readonly<Props>): ReactNode {
  const type = useRoomyType({ step: STEPS[field], rooms: [rooms[field]] });
  return (
    <RoomyLabel
      {...rooms[field]}
      {...{ x, type }}
      fit={{ slotId: `copy.${field}`, fieldPath: ["copy", field] }}
    />
  );
}
