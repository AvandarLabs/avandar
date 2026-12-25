import { KEY, ROWS } from "../triagePlaces.constants";
import type { LabelRoom } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "../CoordinateQualityTriage.schema";

/** The rooms of everything a row says. */
export type RowRooms = Record<"name" | "latitude" | "longitude", LabelRoom>;

/** From the middle of a row's key to its values, and to where they end. */
const VALUES = { y: 23, bottom: 56 } as const;

/**
 * Where a row's name and values stand. A value is written the way it was
 * supplied, so text keeps its quotes and a missing one reads "null".
 */
export function getRowRooms({
  row,
  index,
}: Readonly<{ row: Input["rows"][number]; index: number }>): RowRooms {
  const y = ROWS.y + index * ROWS.pitch;
  const getValueRoom = (value: Input["rows"][number]["latitude"]) => {
    return {
      text: JSON.stringify(value),
      width: ROWS.columnWidth,
      maxLines: 3,
      y: y + VALUES.y,
      bottom: y + VALUES.bottom,
    };
  };
  return {
    name: {
      text: row.id,
      width: ROWS.right - ROWS.idX,
      maxLines: 1,
      y: y + KEY.baseline,
      bottom: y + KEY.baseline + 4,
    },
    latitude: getValueRoom(row.latitude),
    longitude: getValueRoom(row.longitude),
  };
}
