import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { EXPERIMENT_PLACES } from "../experimentPlaces.constants";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ReactNode } from "react";

type Props = { index: number; lane: number; text: string; type: RoomyType };

/** From the middle of the lane to the first line, and to the last one. */
const LINE = { y: -15, bottom: 6 };

/** The distance that a learner expects, as the author wrote it. */
export function PredictionValue({
  index,
  lane,
  text,
  type,
}: Readonly<Props>): ReactNode {
  return (
    <LabelInRoom
      {...EXPERIMENT_PLACES.row.value}
      y={lane + LINE.y + type.drop}
      text={text}
      fontSize={type.fontSize}
      maxLines={2}
      bottom={lane + LINE.bottom}
      fit={{
        slotId: `learners.${index}.predictionValue`,
        fieldPath: ["learners", index, "predictionDistance"],
      }}
    />
  );
}
