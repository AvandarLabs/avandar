import { ROWS } from "./bufferLayout.constants";

/** The place of a label: its first line and how far it may reach. */
export type Room = {
  y: number;
  bottom: number;
  width: number;
  maxLines: number;
};

/** The room of a location's name in a row. */
export function getNameRoom({
  row,
  width,
}: Readonly<{ row: number; width: number }>): Room {
  const y = ROWS.y + row * ROWS.pitch;
  return { y, bottom: y + 35, width, maxLines: 3 };
}
