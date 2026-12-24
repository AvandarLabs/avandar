import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getRoomyTypeFromRooms } from "./getRoomyTypeFromRooms";
import type { LabelRoom, RoomyType } from "./getRoomyTypeFromRooms";

/** The sizes a graphic is laid out for, by step of the type scale. */
const USUAL_SIZES = { "3xs": 12, xs: 14, md: 16, xl: 18, "2xl": 20 } as const;

/** The size the theme gives a step of its type scale, as far as rooms allow. */
export function useRoomyType({
  step,
  rooms,
}: Readonly<{
  step: keyof typeof USUAL_SIZES;
  rooms: readonly LabelRoom[];
}>): RoomyType {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const themeSize = GraphicThemeHooks.useGraphicFontSize(step);
  return getRoomyTypeFromRooms({
    role,
    themeSize,
    usualSize: USUAL_SIZES[step],
    rooms,
  });
}
