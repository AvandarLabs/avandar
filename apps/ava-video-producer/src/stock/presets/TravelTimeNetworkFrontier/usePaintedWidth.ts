import { getPaintedWidthFromLayout } from "../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import {
  getRoomyLabelLayout,
  type LabelRoom,
  type RoomyType,
} from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** How wide a label is painted, the theme's letter spacing included. */
export function usePaintedWidth({
  room: { text, width },
  type: { fontSize },
}: Readonly<{ room: LabelRoom; type: RoomyType }>): number {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const layout = getRoomyLabelLayout({ text, width, role, fontSize });
  return layout ? Math.min(getPaintedWidthFromLayout(layout), width) : width;
}
