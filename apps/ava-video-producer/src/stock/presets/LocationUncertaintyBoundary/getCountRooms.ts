import type { LabelRoom } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";

const WIDTH = 262;

/** The room for a count, and under it for the words that say what of. */
export function getCountRooms({
  numRecords,
  text,
}: Readonly<{ numRecords: number; text: string }>): Record<
  "count" | "word",
  LabelRoom
> {
  return {
    count: {
      text: String(numRecords),
      width: WIDTH,
      maxLines: 1,
      y: 528,
      bottom: 535,
    },
    word: { text, width: WIDTH, maxLines: 5, y: 547, bottom: 589 },
  };
}
