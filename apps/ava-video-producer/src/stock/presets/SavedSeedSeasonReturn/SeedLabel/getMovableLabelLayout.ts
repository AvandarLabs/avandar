import { getPaintedLabelLayout } from "../../../primitives/LabelInRoom/getPaintedLabelLayout";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";

/** The room of a label that may stand anywhere. */
export type MovableRoom = {
  width: number;
  maxLines: number;
  /** From its first baseline to the end of its room. */
  height: number;
};

/**
 * The lines of a label before it is known where it stands, to find the place
 * for it or for its neighbors. They are the same everywhere on the stage.
 */
export function getMovableLabelLayout({
  text,
  room: { height, ...room },
  type: { fontSize },
  role,
}: Readonly<{
  text: string;
  room: MovableRoom;
  type: RoomyType;
  role: ResolvedTypeStyle;
}>): StockTextLayout | undefined {
  // The top of the stage must not cut the letters off.
  const y = 2 * fontSize;
  return getPaintedLabelLayout({
    ...room,
    ...{ text, fontSize, role, y },
    x: 0,
    bottom: y + height,
  });
}
