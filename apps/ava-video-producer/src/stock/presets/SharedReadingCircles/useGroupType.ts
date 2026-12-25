import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { getReaderNumbers } from "./getReaderNumbers";
import { getGroupLine } from "./readingPlaces.constants";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./SharedReadingCircles.schema";

const ROOM = { maxLines: 1, y: 0, bottom: 8 };

/** The sizes of the count and of the readers of a table. */
export function useGroupType({
  learners,
  readingGroups,
  startingShelf: shelf,
}: Readonly<Input>): Record<"count" | "readers", RoomyType> {
  const line = getGroupLine({ shelf, numTables: readingGroups.length });
  return {
    count: useRoomyType({
      step: "xs",
      rooms: readingGroups.map(({ learnerIds }) => {
        const text = `${learnerIds.length} / ${learners.length}`;
        return { ...ROOM, ...line.count, text };
      }),
    }),
    readers: useRoomyType({
      step: "3xs",
      rooms: readingGroups.map(({ learnerIds }) => {
        const text = getReaderNumbers({ learnerIds, learners });
        return { ...ROOM, ...line.readers, text };
      }),
    }),
  };
}
