import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { getRecordRoom } from "./getRecordRoom";
import { RecordRow } from "./RecordRow";
import type { getAssignmentsFromLocations } from "./getAssignmentsFromLocations";
import type { ReactNode } from "react";

type Props = {
  assignments: ReturnType<typeof getAssignmentsFromLocations>;
  focusedLocationId: string;
  frame: number;
  accent: string;
};

/** Every record once, with a cell for the one district it surely lies in. */
export function RecordRows({
  assignments,
  focusedLocationId,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const type = useRoomyType({
    step: "xs",
    rooms: assignments.map(({ label }, index) => {
      return getRecordRoom({ label, index });
    }),
  });
  return (
    <g>
      {assignments.map((location, index) => {
        return (
          <RecordRow
            key={location.id}
            {...{ location, index, frame, accent, type }}
            isFocused={location.id === focusedLocationId}
          />
        );
      })}
    </g>
  );
}
