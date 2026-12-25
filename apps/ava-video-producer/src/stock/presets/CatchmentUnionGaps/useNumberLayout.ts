import { getPaintedWidthFromLayout } from "../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { getRoomyLabelLayout } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BADGE } from "./catchmentPlaces.constants";
import type { LabelRoom } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";

type NumberLayout = {
  room: LabelRoom;
  type: ReturnType<typeof useRoomyType>;
  /** The heaviest line around the badge that the figures leave free. */
  freeLine: number;
};

/** No line gets thinner than this, however wide the figures are. */
const THINNEST_LINE = 1;

/** How the number of a badge is set, and how much of the badge it takes. */
export function useNumberLayout({
  index,
  y,
}: Readonly<{ index: number; y: number }>): NumberLayout {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const room = {
    text: String(index + 1),
    width: 2 * BADGE.radius,
    maxLines: 1,
    y: y + 4,
    bottom: y + 5.5,
  };
  const type = useRoomyType({ step: "3xs", rooms: [room] });
  const layout = getRoomyLabelLayout({
    text: room.text,
    width: room.width,
    role,
    fontSize: type.fontSize,
  });
  const width = layout ? getPaintedWidthFromLayout(layout) : room.width;
  return {
    room,
    type,
    freeLine: Math.max(THINNEST_LINE, 2 * BADGE.radius - width),
  };
}
