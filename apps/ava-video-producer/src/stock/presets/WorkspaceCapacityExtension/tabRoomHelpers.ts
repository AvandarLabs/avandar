import { TAB } from "./capacityPlaceHelpers";
import type { LabelRoom } from "../../primitives/RoomyLabel/roomyLabelHelpers";

/** The room for the number of a place, on a tab with this top. */
export function getNumberRoom({
  place,
  y,
}: Readonly<{ place: number; y: number }>): LabelRoom {
  return {
    text: String(place + 1),
    width: 58,
    maxLines: 1,
    y: y + 16,
    bottom: y + 24,
  };
}

/** The room for a name, under the number of a tab with this top. */
export function getNameRoom({
  name,
  y,
}: Readonly<{ name: string; y: number }>): LabelRoom {
  return {
    text: name,
    width: 68,
    maxLines: 6,
    y: y + 36,
    bottom: y + TAB.height - 5,
  };
}
