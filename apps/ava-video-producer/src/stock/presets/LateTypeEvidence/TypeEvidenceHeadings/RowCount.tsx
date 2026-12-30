import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { HEADING_ROOMS } from "../useHeadingType";
import type { ReactNode } from "react";

/** The room of the figure, beside the longest line that names the rows. */
const WIDTH = 60;

/** How many rows the column has, at the end of the line that says so. */
export function RowCount({
  numRows,
}: Readonly<{ numRows: number }>): ReactNode {
  const { y, bottom } = HEADING_ROOMS.rows;
  const room = { bottom, text: String(numRows), width: WIDTH, maxLines: 1 };
  const { fontSize, drop } = useRoomyType({
    step: "xl",
    rooms: [{ ...room, y }],
  });
  return (
    <LabelInRoom
      {...{ ...room, fontSize }}
      x={900}
      y={y + drop}
      anchor="end"
      fit={{ slotId: "rowCount", fieldPath: ["values"] }}
    />
  );
}
