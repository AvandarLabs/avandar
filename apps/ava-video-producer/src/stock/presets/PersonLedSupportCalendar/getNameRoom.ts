import type { LabelRoom } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { PlannerBox } from "./plannerPlaces";

/** From the side of a card to its name. */
export const NAME_INSET = 5;

/** The room for a commitment's name in its card, under a hand on the tab. */
export function getNameRoom({
  text,
  box: { y, width, height },
}: Readonly<{ text: string; box: PlannerBox }>): LabelRoom {
  return {
    text,
    width: width - 2 * NAME_INSET,
    maxLines: 8,
    y: y + 14.5,
    bottom: y + height - 2,
  };
}
