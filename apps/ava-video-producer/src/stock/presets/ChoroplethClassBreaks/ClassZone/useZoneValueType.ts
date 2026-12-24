import {
  getRoomyTypeFromRooms,
  type RoomyType,
} from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  CLASS_BREAK_USUAL_SIZE,
  ZONE_GRID,
} from "../classBreakPlaces.constants";
import type { Input } from "../ChoroplethClassBreaks.schema";

/** The room of a value, from the upper left corner of its zone. */
export const ZONE_VALUE = {
  /** The left edge of the words of a zone. */
  x: 10,
  /** The width of the words of a zone. */
  width: ZONE_GRID.width - 20,
  /** The first baseline of a value. */
  y: 77,
  /** The end of the room under it. */
  bottom: 128,
  /** The most lines of a value that is longer than its zone is wide. */
  maxLines: 4,
} as const;

/** One type size for the values of all zones, in digits that stand out. */
export function useZoneValueType(zones: Input["zones"]): RoomyType {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const themeSize = GraphicThemeHooks.useGraphicFontSize("2xl");
  const { width, y, bottom } = ZONE_VALUE;
  return getRoomyTypeFromRooms({
    ...{ role, themeSize, usualSize: CLASS_BREAK_USUAL_SIZE.label },
    rooms: zones.flatMap(({ value }) => {
      return value === null
        ? []
        : [{ text: String(value), width, maxLines: 1, y, bottom }];
    }),
  });
}
