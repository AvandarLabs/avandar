import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getLabelRise } from "./getLabelRise";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { MovableRoom } from "./getMovableLabelLayout";

/** The size of a label that grows upward, and how far up it reaches. */
export type RisingType = {
  /** The size of its letters. */
  type: RoomyType;
  /** From its last baseline to the top of its first line. */
  height: number;
};

/** The size of a `RisingLabel` and its height, for what stands over it. */
export function useRisingType({
  step,
  text,
  room,
}: Readonly<{
  step: Parameters<typeof useRoomyType>[0]["step"];
  text: string;
  room: MovableRoom;
}>): RisingType {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const { height, ...column } = room;
  const type = useRoomyType({
    step,
    rooms: [{ ...column, text, y: 0, bottom: height }],
  });
  const rise = getLabelRise({ texts: [text], room, type, role });
  return { type, height: rise + type.fontSize };
}
