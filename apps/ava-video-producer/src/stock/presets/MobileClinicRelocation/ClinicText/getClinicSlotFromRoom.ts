import {
  getRoomyLabelSlot,
  type LabelRoom,
} from "../../../primitives/LabelInRoom/getRoomyLabelSlot";
import { getSlotWithRoomForSpacing } from "../../../primitives/LabelInRoom/getSlotWithRoomForSpacing";
import { getTypeStyleWithOpenLines } from "../../../primitives/LabelInRoom/getTypeStyleWithOpenLines";
import { getTypeStyleWithRoom } from "../../../primitives/LabelInRoom/getTypeStyleWithRoom";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";

/**
 * What to measure for words in a room: at the theme's letter spacing and line
 * height as far as the room allows, and with lines that never touch.
 */
export function getClinicSlotFromRoom({
  room,
  role,
  item,
}: Readonly<{
  room: LabelRoom;
  /** The theme's type style for words. */
  role: ResolvedTypeStyle;
  /** The graphic a failure names. */
  item: string;
}>): WrappedTextSlot {
  const { bottom } = room;
  const slot = getSlotWithRoomForSpacing({
    bottom,
    slot: getRoomyLabelSlot({
      ...room,
      role: getTypeStyleWithOpenLines(role),
      item,
    }),
  });
  return { ...slot, role: getTypeStyleWithRoom({ slot, bottom }) };
}
