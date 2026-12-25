import { getRoomyLabelLayout } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { LabelRoom } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";

/**
 * How far right a centered label starts so that its letters are in the middle.
 * A browser adds the theme's letter spacing after the last letter too, and
 * centers the line with it.
 */
export function useSpacingShift({
  room,
  fontSize,
}: Readonly<{
  room: LabelRoom;
  fontSize: Parameters<typeof getRoomyLabelLayout>[0]["fontSize"];
}>): number {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const { text, width } = room;
  const layout = getRoomyLabelLayout({ text, width, role, fontSize });
  /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
     Only the Classic layout is painted by a browser, which spaces the last
     letter too. Every other layout is centered on its letters already. */
  return layout?.profile === "classic"
    ? (Math.max(0, role.letterSpacing ?? 0) * fontSize) / 2
    : 0;
}
