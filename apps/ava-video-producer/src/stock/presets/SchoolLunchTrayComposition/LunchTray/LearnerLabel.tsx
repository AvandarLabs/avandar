import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { LUNCH_PLACES } from "../lunchPlaces.constants";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ReactNode } from "react";

type Props = { text: string; index: number; x: number; type: RoomyType };

const { nameBottom, nameWidth, nameY } = LUNCH_PLACES.learner;

/** Names the learner whose tray stands below. */
export function LearnerLabel({
  text,
  index,
  x,
  type,
}: Readonly<Props>): ReactNode {
  return (
    <LabelInRoom
      {...{ text, x }}
      y={nameY + type.drop}
      width={nameWidth}
      bottom={nameBottom}
      fontSize={type.fontSize}
      maxLines={3}
      anchor="middle"
      fit={{
        slotId: `learners.${index}.label`,
        fieldPath: ["learners", index, "label"],
      }}
    />
  );
}
