import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { FOOTPRINT_WIDTH, type getZoneRooms } from "./getZoneRooms";
import type { SummaryTypes } from "./ZoneSummary";
import type { ReactNode } from "react";

type Props = {
  rooms: ReturnType<typeof getZoneRooms>;
  /** The left edge of the zone's table. */
  x: number;
  types: SummaryTypes;
  /** Where the zone is in the input. */
  path: ReadonlyArray<string | number>;
};

/** A zone's records over its people, and under them what that comes to. */
export function ZoneNumbers({
  rooms,
  x,
  types,
  path,
}: Readonly<Props>): ReactNode {
  const slot = path.join(".");
  const fieldPath = [...path, "cellIds"];
  return (
    <>
      <RoomyLabel
        {...rooms.fraction}
        x={x + FOOTPRINT_WIDTH}
        type={types.fraction}
        fit={{ slotId: `${slot}.fraction`, fieldPath }}
      />
      <RoomyLabel
        {...rooms.value}
        x={x}
        type={types.value}
        fit={{ slotId: `${slot}.value`, fieldPath }}
      />
    </>
  );
}
