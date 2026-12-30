import { DISTRICT_ROWS } from "./getMapPointFromPosition";
import type { LabelRoom } from "../../primitives/RoomyLabel/roomyLabelHelpers";

/** The room for a district's name between its number and its cell. */
export function getDistrictRoom({
  label,
  index,
}: Readonly<{ label: string; index: number }>): LabelRoom {
  const top = DISTRICT_ROWS.y + index * DISTRICT_ROWS.pitch;
  return {
    text: label,
    width: 324,
    maxLines: 4,
    y: top + 16,
    bottom: top + 38,
  };
}
