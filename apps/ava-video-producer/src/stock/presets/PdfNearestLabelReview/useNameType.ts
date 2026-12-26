import { prop } from "@avandar/utils";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { unresolvedMessage } from "./PdfNearestLabelReview.controls";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./PdfNearestLabelReview.schema";

/** The room of a name from the top of its card, on one line or two. */
export const NAME_ROOM: {
  /** The first baseline. */
  y: number;
  /** Where its last letters end. */
  bottom: number;
  /** The width of its column. */
  width: number;
  /** The most lines it takes. */
  maxLines: number;
} = { y: 28, bottom: 54, width: 344, maxLines: 2 };

/** The width of the column a name has in the result. */
export const RESULT_WIDTH = 212;

/** The size of a name, the same on its card and in the result. */
export function useNameType({ labels }: Readonly<Input>): RoomyType {
  const texts = labels.map(prop("text"));
  return useRoomyType({
    step: "md",
    rooms: [
      ...texts.map((text) => {
        return { ...NAME_ROOM, text };
      }),
      ...[...texts, unresolvedMessage.message].map((text) => {
        return { ...NAME_ROOM, text, width: RESULT_WIDTH, maxLines: 1 };
      }),
    ],
  });
}
