import { TABLES } from "./groupingPlaces";
import type { LabelRoom } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";

/** The room of a table's title, above the line it stands on. */
export function getTitleRoomFromLabel(text: string): LabelRoom {
  return { text, width: TABLES.width, maxLines: 3, y: 90, bottom: 128 };
}
