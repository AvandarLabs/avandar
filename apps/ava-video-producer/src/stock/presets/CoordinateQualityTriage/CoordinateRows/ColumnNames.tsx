import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { COLUMNS, ROWS } from "../triagePlaces.constants";
import type { ReactNode } from "react";

/** The two fields of a row over their values, each with its limit. */
export function ColumnNames(): ReactNode {
  const rooms = COLUMNS.map(({ field, limit }) => {
    return {
      text: `${field} ±${limit}`,
      width: ROWS.columnWidth,
      maxLines: 1,
      y: ROWS.headsY,
      bottom: ROWS.headsY + 3,
    };
  });
  const type = useRoomyType({ step: "3xs", rooms });
  return (
    <g>
      {COLUMNS.map(({ field, x }, index) => {
        return (
          <RoomyLabel
            key={field}
            {...rooms[index]}
            {...{ x, type }}
            fit={{ slotId: `columns.${field}`, fieldPath: ["rows"] }}
          />
        );
      })}
    </g>
  );
}
