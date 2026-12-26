import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { MAP_FRAME, ROWS } from "./displacementPlaces.constants";
import { getLocationRooms } from "./getLocationRooms";
import { RowSign } from "./RowSign";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { DisplacementCues } from "./getDisplacementCues";
import type { DisplayPlace } from "./getDisplayPlacesFromLocations";
import type { DisplacementMap } from "./getMapPoint";
import type { ReactNode } from "react";

type Props = {
  map: DisplacementMap;
  place: Pick<DisplayPlace, "id" | "label">;
  index: number;
  type: RoomyType;
  cues: DisplacementCues;
  frame: number;
  accent: string;
  /** What the right half of the row says. */
  children: ReactNode;
};

/** The names of the text slots in a row, on each side. */
const SLOTS = {
  local: { number: "localNumber", name: "localLabel" },
  display: { number: "publicNumber", name: "label" },
} as const;

/** One location in the list under a map, with the sign it has on that map. */
export function LocationRow({
  map,
  place: { id, label },
  index,
  type,
  cues,
  frame,
  accent,
  children,
}: Readonly<Props>): ReactNode {
  const left = map === "local" ? MAP_FRAME.localX : MAP_FRAME.displayX;
  const { number, name } = getLocationRooms({ index, label });
  const slot = `locations.${index}`;
  const fieldPath = ["locations", index];
  return (
    <g>
      <RowSign {...{ map, id, y: number.y, cues, frame, accent }} />
      <RoomyLabel
        {...{ ...number, type, x: left + ROWS.numberX }}
        fit={{
          slotId: `${slot}.${SLOTS[map].number}`,
          fieldPath: [...fieldPath, "id"],
        }}
      />
      <RoomyLabel
        {...{ ...name, type, x: left + ROWS.nameX }}
        fit={{
          slotId: `${slot}.${SLOTS[map].name}`,
          fieldPath: [...fieldPath, "label"],
        }}
      />
      {children}
    </g>
  );
}
