import type { LabelRoom } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";

/** A note, and how far it stands below the fields. */
export const NOTE: Record<"width" | "height" | "below", number> = {
  width: 200,
  height: 36,
  below: 7,
};
/** The left side of each of the two notes. */
export const NOTE_X: Record<"method" | "reviewState", number> = {
  method: 496,
  reviewState: 708,
};
/** The words of a note from its sides, and from its middle down. */
const WORDS = { padding: 8, baseline: 5, bottom: 14 };

/** The room for the word of a note whose top is at a height. */
export function getNoteRoom(y: number): Omit<LabelRoom, "text"> {
  const middle = y + NOTE.height / 2;
  return {
    width: NOTE.width - 2 * WORDS.padding,
    maxLines: 1,
    y: middle + WORDS.baseline,
    bottom: middle + WORDS.bottom,
  };
}
