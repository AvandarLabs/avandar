import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { NAME_PITCH, WORDS } from "./useClassroomType";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./ClassroomAccessRearrangement.schema";
import type { ReactNode } from "react";

type Props = { learners: Input["learners"]; type: RoomyType };

/** Where the numbers stand, left of the names. */
const NUMBER = { x: 735, width: 24, maxLines: 1 };

/**
 * The names of the learners beside the numbers they carry through the room.
 * The roster stays as it is from the first frame to the last.
 */
export function ClassroomRoster({
  learners,
  type: { fontSize, drop },
}: Readonly<Props>): ReactNode {
  const { y, bottom, ...name } = WORDS.name;
  return learners.map((learner, index) => {
    const row = {
      fontSize,
      y: y + drop + index * NAME_PITCH,
      bottom: bottom + index * NAME_PITCH,
    };
    return (
      <g key={learner.id} data-classroom-roster={learner.id}>
        <LabelInRoom
          {...NUMBER}
          {...row}
          text={String(index + 1)}
          fit={{
            slotId: `roster.${index}.index`,
            fieldPath: ["learners", index],
          }}
        />
        <LabelInRoom
          {...name}
          {...row}
          text={learner.label}
          fit={{
            slotId: `roster.${index}.label`,
            fieldPath: ["learners", index, "label"],
          }}
        />
      </g>
    );
  });
}
