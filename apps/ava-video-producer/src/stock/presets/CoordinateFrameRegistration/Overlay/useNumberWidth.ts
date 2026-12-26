import { getPaintedWidthFromLayout } from "../../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { getRoomyLabelLayout } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LABEL_ROOMS } from "../labelRooms.constants";
import { GRID } from "../registrationPlaces.constants";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";

/** Measures how wide a number is painted, the theme's letter spacing too. */
export function useNumberWidth({
  fontSize,
}: Readonly<RoomyType>): (text: string) => number {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const { width, maxLines } = LABEL_ROOMS.edge;
  return (text) => {
    const layout = getRoomyLabelLayout({
      text,
      width: GRID.size,
      maxLines,
      role,
      fontSize,
    });
    return layout ? getPaintedWidthFromLayout(layout) : width;
  };
}
