import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getRoomyTypeFromRooms,
  type LabelRoom,
  type RoomyType,
} from "./getRoomyTypeFromRooms";

/** The steps of the type scale these labels read. */
export type TypeStep = "3xs" | "xs" | "md" | "xl";

/** The size every such label has room for, whatever it says. */
const SMALLEST = 12;

/**
 * The size the theme gives a step of its type scale, or the next smaller one
 * at which every label of a group keeps its words whole in its own room.
 */
export function useFittingType({
  step,
  rooms,
}: Readonly<{
  step: TypeStep;
  rooms: readonly LabelRoom[];
}>): RoomyType {
  return getRoomyTypeFromRooms({
    role: GraphicThemeHooks.useGraphicTokens().text.graphic.data,
    themeSize: GraphicThemeHooks.useGraphicFontSize(step),
    usualSize: SMALLEST,
    rooms,
  });
}
