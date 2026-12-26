import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FIT_TEXT_SIZES } from "../FitText/wrapTextToLines";
import { isLabelRoomFitting } from "../LabelInRoom/isLabelRoomFitting";
import type { LabelRoom, RoomyType } from "./getRoomyTypeFromRooms";

/**
 * The size the theme gives a step of the type scale, for labels that belong
 * together and that `LabelInRoom` paints. A larger step is followed as far as
 * whole words fit every one of their rooms, and a smaller one always. Unlike
 * `useRoomyType`, it counts on letters moving closer where there is no room
 * for the theme's spacing.
 */
export function useTypeAtThemeStep({
  step,
  usualSize,
  rooms,
  item,
}: Readonly<{
  step: string;
  /** The size the graphic is laid out for at this step. */
  usualSize: number;
  rooms: readonly LabelRoom[];
  /** The preset the labels belong to. */
  item: string;
}>): RoomyType {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const themeSize = GraphicThemeHooks.useGraphicFontSize(step);
  const types = FIT_TEXT_SIZES.map((fontSize) => {
    return { fontSize, drop: Math.max(0, fontSize - usualSize) };
  });
  const fitting = [...types].reverse().find(({ fontSize, drop }) => {
    return (
      fontSize <= themeSize &&
      (fontSize <= usualSize ||
        rooms.every((room) => {
          return isLabelRoomFitting({
            role,
            item,
            room: {
              ...room,
              x: 0,
              fontSize,
              y: room.y + drop,
              fit: { slotId: "themed-type", fieldPath: [] },
            },
          });
        }))
    );
  });
  return fitting ?? types[0];
}
