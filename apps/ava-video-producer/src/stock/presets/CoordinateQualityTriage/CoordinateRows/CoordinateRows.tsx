import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { ColumnNames } from "./ColumnNames";
import { CoordinateRow } from "./CoordinateRow";
import { getRowRooms } from "./getRowRooms";
import type { TriagedRow } from "../makeCoordinateTriageFromInputAndFrame";
import type { ReactNode } from "react";
import { prop } from "@avandar/utils";

type Props = {
  rows: readonly TriagedRow[];
  frame: number;
  accent: string;
  /** Without them, neither a value nor a column is drawn. */
  hasValues: boolean;
};

/** Every supplied row under the names of its two fields. */
export function CoordinateRows({
  rows,
  frame,
  accent,
  hasValues,
}: Readonly<Props>): ReactNode {
  const rooms = rows.map((row, index) => {
    return getRowRooms({ row, index });
  });
  const types = {
    name: useRoomyType({
      step: "3xs",
      rooms: rooms.map(prop("name")),
    }),
    values: useRoomyType({
      step: "3xs",
      rooms: rooms.flatMap(({ latitude, longitude }) => {
        return [latitude, longitude];
      }),
    }),
  };
  return (
    <g>
      {hasValues ? <ColumnNames /> : undefined}
      {rows.map((row, index) => {
        return (
          <CoordinateRow
            key={row.id}
            {...{ row, types, frame, accent, hasValues }}
            rooms={rooms[index]}
          />
        );
      })}
    </g>
  );
}
