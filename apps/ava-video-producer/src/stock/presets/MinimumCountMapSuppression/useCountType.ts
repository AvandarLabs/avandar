import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { CARD_ROOMS, ONE_LINE } from "./suppressionPlaces.constants";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";

/** The widest count a cell can have. */
const WIDEST = "100";

/**
 * The size of all counts on both sides. It follows the widest count there can
 * be, not the counts there are, so no size tells how long a held-back one is.
 */
export function useCountType(): RoomyType {
  const { countWidth, countY, countBottom } = CARD_ROOMS;
  return useRoomyType({
    step: "2xl",
    rooms: [
      {
        text: WIDEST,
        width: countWidth,
        maxLines: ONE_LINE,
        y: countY,
        bottom: countBottom,
      },
    ],
  });
}
