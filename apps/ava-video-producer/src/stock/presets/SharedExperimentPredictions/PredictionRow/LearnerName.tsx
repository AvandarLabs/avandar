import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { EXPERIMENT_PLACES } from "../experimentPlaces.constants";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  index: number;
  label: string;
  lane: number;
  type: RoomyType;
};

const { name, ordinal } = EXPERIMENT_PLACES.row;
/** From the middle of the lane to the first line, and to the end of a name. */
const LINE = { y: -15, bottom: 24 };

/** The number on a learner's flag, and their name. */
export function LearnerName({
  accent,
  index,
  label,
  lane,
  type,
}: Readonly<Props>): ReactNode {
  const line = { y: lane + LINE.y + type.drop, fontSize: type.fontSize };
  return (
    <>
      <LabelInRoom
        {...{ ...line, ...ordinal, color: accent }}
        text={String(index + 1)}
        maxLines={1}
        bottom={lane + LINE.bottom}
        fit={{
          slotId: `learners.${index}.index`,
          fieldPath: ["learners", index],
        }}
      />
      <LabelInRoom
        {...{ ...line, ...name }}
        text={label}
        maxLines={3}
        bottom={lane + LINE.bottom}
        fit={{
          slotId: `learners.${index}.label`,
          fieldPath: ["learners", index, "label"],
        }}
      />
    </>
  );
}
