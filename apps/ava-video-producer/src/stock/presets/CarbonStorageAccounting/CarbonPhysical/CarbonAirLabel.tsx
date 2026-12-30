import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { CARBON_PLACES } from "../carbonPlaces.constants";
import type { ReactNode } from "react";

const { air } = CARBON_PLACES;

/** The name of the air, on its band over the plant. */
export function CarbonAirLabel({
  text,
}: Readonly<{ text: string }>): ReactNode {
  const room = {
    text,
    width: air.width - 24,
    maxLines: 3,
    y: air.y + 18,
    bottom: air.y + air.height - 2,
  };
  return (
    <RoomyLabel
      {...room}
      x={air.x + 12}
      type={useRoomyType({ step: "3xs", rooms: [room] })}
      card="surface"
      fit={{ slotId: "copy.air", fieldPath: ["copy", "air"] }}
    />
  );
}
