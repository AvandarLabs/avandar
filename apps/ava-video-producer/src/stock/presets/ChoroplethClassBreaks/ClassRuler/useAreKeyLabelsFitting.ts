import { getRoomyLabelLayout } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  CLASS_BREAK_USUAL_SIZE,
  ZONE_GRID,
} from "../classBreakPlaces.constants";

/** The words of a point in the key, from its first baseline down. */
export const KEY_ENTRY = {
  /** From the point to its words. */
  inset: 14,
  /** The width of the words. */
  width: ZONE_GRID.width - 14,
  /** The value, on a line of its own. */
  value: { rise: 0, depth: 4, maxLines: 1 },
  /** The name of the zone, under it. */
  name: { rise: 15.6, depth: 35.5, maxLines: 2 },
} as const;

/** Whether every value has room on one line, and every name on two. */
export function useAreKeyLabelsFitting(
  entries: ReadonlyArray<{ label: string; value: number }>,
): boolean {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const { width, value: valueRoom, name } = KEY_ENTRY;
  return entries.every(({ label, value }) => {
    return [
      { text: String(value), maxLines: valueRoom.maxLines },
      { text: label, maxLines: name.maxLines },
    ].every((room) => {
      const type = { role, fontSize: CLASS_BREAK_USUAL_SIZE.label };
      return getRoomyLabelLayout({ ...room, ...type, width }) !== undefined;
    });
  });
}
