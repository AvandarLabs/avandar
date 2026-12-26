import { ROWS } from "./displacementPlaces.constants";
import type { LabelRoom } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";

/** The words that a row has on both sides. */
export type LocationRooms = { number: LabelRoom; name: LabelRoom };

/** The number and the name in the row of a location. */
export function getLocationRooms({
  index,
  label,
}: Readonly<{ index: number; label: string }>): LocationRooms {
  const y = ROWS.y + index * ROWS.pitch;
  return {
    number: {
      text: String(index + 1),
      width: 18,
      maxLines: 1,
      y,
      bottom: y + 12,
    },
    name: {
      text: label,
      width: ROWS.nameWidth,
      maxLines: 3,
      y,
      bottom: y + ROWS.pitch - 13,
    },
  };
}
