import { getPaintedWidthFromLayout } from "../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import {
  getRoomyLabelLayout,
  type LabelRoom,
  type RoomyType,
} from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** How wide the widest of some labels is painted, its letter spacing too. */
export function usePaintedWidth({
  rooms,
  type: { fontSize },
}: Readonly<{ rooms: readonly LabelRoom[]; type: RoomyType }>): number {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const widths = rooms.map(({ text, width }) => {
    const layout = getRoomyLabelLayout({ text, width, role, fontSize });
    return layout ? Math.min(getPaintedWidthFromLayout(layout), width) : width;
  });
  return Math.max(0, ...widths);
}
