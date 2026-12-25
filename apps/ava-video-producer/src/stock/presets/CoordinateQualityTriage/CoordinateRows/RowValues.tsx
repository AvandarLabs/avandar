import { useOutcomeColor } from "../TriageKey/useOutcomeColor";
import { COLUMNS } from "../triagePlaces.constants";
import { LitValue } from "./LitValue";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { TriagedRow } from "../makeCoordinateTriageFromInputAndFrame";
import type { RowRooms } from "./getRowRooms";
import type { ReactNode } from "react";

type Props = {
  row: TriagedRow;
  rooms: RowRooms;
  type: RoomyType;
  frame: number;
  accent: string;
};

/** The two values of a row, each under the name of its column. */
export function RowValues({
  row,
  rooms,
  type,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const color = useOutcomeColor(accent)(row.outcome);
  return (
    <g data-coordinate-value={row.id}>
      {COLUMNS.map(({ field, x }) => {
        return (
          <LitValue
            key={field}
            {...{ row, field, x, frame, color, type }}
            room={rooms[field]}
          />
        );
      })}
    </g>
  );
}
