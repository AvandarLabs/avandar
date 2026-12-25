import { getPaintedWidthFromLayout } from "../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { getRoomyLabelLayout } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";

/** A width that any number fits, with what Classic adds to its estimate. */
export const FIGURES_WIDTH = 184;

type GetLineRoleOptions = {
  role: ResolvedTypeStyle;
  text: string;
  fontSize: RoomyType["fontSize"];
  /** The width the line is measured in. */
  width: number;
  /** The width it has room for as it is painted. */
  room: number;
};

/**
 * The type style of a text on one line. Its letters are as far apart as the
 * theme sets them, or closer where the line would otherwise leave its room.
 */
export function getLineRole({
  role,
  text,
  fontSize,
  width,
  room,
}: Readonly<GetLineRoleOptions>): ResolvedTypeStyle {
  const { letterSpacing = 0, ...unspaced } = role;
  const layout = getRoomyLabelLayout({
    ...{ text, fontSize, width },
    maxLines: 1,
    role: unspaced,
  });
  if (!layout || letterSpacing <= 0) {
    return role;
  }
  const free = room - getPaintedWidthFromLayout(layout);
  const widest = Math.max(0, free / (text.length * fontSize));
  return { ...role, letterSpacing: Math.min(letterSpacing, widest) };
}
