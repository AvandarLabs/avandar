import { prop } from "@avandar/utils";
import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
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
    { field: "definite", count: definite },
    { field: "unresolved", count: total - definite },
    { field: "total", count: total },
  ] as const;
  const rooms = counts.map(({ field, count }) => {
    return getCountRooms({ count, text: copy[field] });
  });
  const countRooms = rooms.map(prop("count"));
  const wordRooms = rooms.map(prop("word"));
  const types = {
    count: useRoomyType({ step: "xl", rooms: countRooms }),
    word: useRoomyType({ step: "3xs", rooms: wordRooms }),
  };
  return (
    <CueFadeIn
      frame={frame}
      cue={LOCATION_CUES.counts}
      last={LOCATION_CUES.countsLast}
      step="reveal"
    >
      {counts.map(({ field, count }, index) => {
        return (
          <RecordCount
            key={field}
            {...{ field, count, types }}
            rooms={rooms[index]}
            x={50 + index * 300}
          />
        );
      })}
    </CueFadeIn>
  );
}
