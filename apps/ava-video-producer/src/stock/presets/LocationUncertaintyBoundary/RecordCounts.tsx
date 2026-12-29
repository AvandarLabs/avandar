import { prop } from "@avandar/utils";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { getCountRooms } from "./getCountRooms";
import { LOCATION_CUES } from "./locationCues";
import { RecordCount } from "./RecordCount";
import type { Input } from "./LocationUncertaintyBoundary.schema";
import type { ReactNode } from "react";

type Props = {
  copy: Input["copy"];
  /** How many records have an answer, and how many there are. */
  counts: { definite: number; total: number };
  frame: number;
};

/** The records with an answer, those without one, and all of them. */
export function RecordCounts({
  copy,
  counts: { definite, total },
  frame,
}: Readonly<Props>): ReactNode {
  const counts = [
    { field: "definite", numRecords: definite },
    { field: "unresolved", numRecords: total - definite },
    { field: "total", numRecords: total },
  ] as const;
  const rooms = counts.map(({ field, numRecords }) => {
    return getCountRooms({ numRecords, text: copy[field] });
  });
  const countRooms = rooms.map(prop("count"));
  const wordRooms = rooms.map(prop("word"));
  const types = {
    count: useRoomyType({ step: "xl", rooms: countRooms }),
    word: useRoomyType({ step: "3xs", rooms: wordRooms }),
  };
  return frame < LOCATION_CUES.counts ? undefined : (
    <g>
      {counts.map(({ field, numRecords }, index) => {
        return (
          <RecordCount
            key={field}
            {...{ field, numRecords, types }}
            rooms={rooms[index]}
            x={50 + index * 300}
          />
        );
      })}
    </g>
  );
}
