import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { AnswerCell } from "./AnswerCell";
import { AssignedDistrict } from "./AssignedDistrict";
import { FocusedRecord } from "./FocusedRecord";
import { RECORD_ROWS } from "./getMapPointFromPosition";
import { getRecordRoom } from "./getRecordRoom";
import { RecordNumber } from "./RecordNumber";
import type { RoomyType } from "../../primitives/RoomyLabel/roomyLabelHelpers";
import type { getAssignmentsFromLocations } from "./getAssignmentsFromLocations";
import type { ReactNode } from "react";

type Props = {
  location: ReturnType<typeof getAssignmentsFromLocations>[number];
  index: number;
  frame: number;
  accent: string;
  isFocused: boolean;
  type: RoomyType;
};

/** A record's number, where its line from the map ends, its name and answer. */
export function RecordRow({
  location,
  index,
  frame,
  accent,
  isFocused,
  type,
}: Readonly<Props>): ReactNode {
  const y = RECORD_ROWS.y + index * RECORD_ROWS.pitch;
  const { id, label, district } = location;
  return (
    <g data-assignment={id} data-district-index={district}>
      {isFocused ? <FocusedRecord {...{ id, y, accent }} /> : undefined}
      <RecordNumber {...{ index, y, isFocused, accent }} />
      <RoomyLabel
        {...getRecordRoom({ label, index })}
        x={RECORD_ROWS.x + 12}
        type={type}
        fit={{
          slotId: `locations.${index}.label`,
          fieldPath: ["locations", index, "label"],
        }}
      />
      <AnswerCell {...{ y, frame }}>
        <AssignedDistrict {...{ id, index, y, district, accent }} />
      </AnswerCell>
    </g>
  );
}
