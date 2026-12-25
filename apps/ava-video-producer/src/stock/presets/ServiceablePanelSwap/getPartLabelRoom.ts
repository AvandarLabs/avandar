import { SERVICE_PART } from "./getServiceLayoutFromInput";
import type { LabelRoom } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";

/** From the sides of a part to its name. */
export const PART_INSET = 7;

/** The room for a part's name, from the part's own upper edge. */
export function getPartLabelRoom(text: string): LabelRoom {
  return {
    text,
    width: SERVICE_PART.width - 2 * PART_INSET,
    maxLines: 5,
    y: 24,
    bottom: SERVICE_PART.height - 10,
  };
}
