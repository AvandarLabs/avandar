import { TALLIES } from "./installPlaces";
import type { LabelRoom } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";

/** The room for the name of a category and for its number. */
export type TallyRooms = Record<"name" | "count", LabelRoom>;

/** Where the words of one category fit, on both sides of its track. */
export function getTallyRooms({
  index,
  label,
  count,
}: Readonly<{ index: number; label: string; count: number }>): TallyRooms {
  const top = TALLIES.y + index * TALLIES.pitch;
  const room = { y: top + 13, bottom: top + TALLIES.height };
  return {
    name: { ...room, text: label, width: TALLIES.nameWidth, maxLines: 2 },
    count: {
      ...room,
      text: String(count),
      width: TALLIES.countWidth,
      maxLines: 1,
    },
  };
}
