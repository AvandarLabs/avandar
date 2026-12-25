import {
  getRoomyTypeFromRooms,
  type LabelRoom,
  type RoomyType,
} from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The size the totals are laid out for. */
const USUAL_SIZE = 24;

/** The size of the totals: the theme's step for figures, as rooms allow. */
export function useFigureType(rooms: readonly LabelRoom[]): RoomyType {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const themeSize = GraphicThemeHooks.useGraphicFontSize("6xl");
  return getRoomyTypeFromRooms({
    role,
    themeSize,
    usualSize: USUAL_SIZE,
    rooms,
  });
}
