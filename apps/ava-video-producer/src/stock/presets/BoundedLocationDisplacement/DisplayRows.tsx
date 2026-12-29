import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { MAP_FRAME, ROWS } from "./displacementPlaces.constants";
import { getDisplacementCues } from "./getDisplacementCues";
import { getLocationRooms } from "./getLocationRooms";
import { LocationRow } from "./LocationRow";
import type { DisplayPlace } from "./getDisplayPlacesFromLocations";
import type { ReactNode } from "react";

type Props = {
  places: readonly DisplayPlace[];
  /** What says that a place is not the true one. */
  approximate: string;
  frame: number;
  accent: string;
};

/** Every location as it is given out, and that its place is approximate. */
export function DisplayRows({
  places,
  approximate,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const details = places.map((_place, index) => {
    const y = ROWS.y + index * ROWS.pitch;
    return {
      text: approximate,
      width: ROWS.detailWidth,
      maxLines: 3,
      y,
      bottom: y + ROWS.pitch - 13,
    };
  });
  const names = places.flatMap(({ label }, index) => {
    return Object.values(getLocationRooms({ index, label }));
  });
  const type = useRoomyType({ step: "3xs", rooms: [...names, ...details] });
  return places.map((place, index) => {
    const cues = getDisplacementCues({ index, numLocations: places.length });
    return (
      <g key={place.id} data-approximate-label={place.id}>
        <LocationRow
          map="display"
          {...{ place, index, type, cues, frame, accent }}
        >
          <RoomyLabel
            {...details[index]}
            x={MAP_FRAME.displayX + ROWS.detailX}
            type={type}
            fit={{
              slotId: `locations.${index}.approximate`,
              fieldPath: ["labels", "approximate"],
            }}
          />
        </LocationRow>
      </g>
    );
  });
}
