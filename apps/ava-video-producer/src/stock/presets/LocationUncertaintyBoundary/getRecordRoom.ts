import { RECORD_ROWS } from "./getMapPointFromPosition";
import type { LabelRoom } from "../../primitives/RoomyLabel/roomyLabelHelpers";

/** The room for a record's name in its row. */
export function getRecordRoom({
  label,
  index,
}: Readonly<{ label: string; index: number }>): LabelRoom {
  const top = RECORD_ROWS.y + index * RECORD_ROWS.pitch;
  return {
    text: label,
    width: 346,
    maxLines: 2,
    y: top + 17,
    bottom: top + 23,
  };
}
