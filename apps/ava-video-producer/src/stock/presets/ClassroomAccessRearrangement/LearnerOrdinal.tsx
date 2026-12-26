import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { useLabelInRoom } from "../../primitives/LabelInRoom/useLabelInRoom";
import { WORDS } from "./useClassroomType";
import type { Point } from "../../graphics-common/graphicCommon.types";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ReactNode } from "react";

type Props = {
  /** Where the learner is on the stage. */
  place: Point;
  learnerIndex: number;
  type: RoomyType;
};

/**
 * The number of a learner beside their head. It is measured where the learner
 * is on the stage, and painted in the group that carries them.
 */
export function LearnerOrdinal({
  place,
  learnerIndex,
  type: { fontSize, drop },
}: Readonly<Props>): ReactNode {
  const { x, y, bottom, ...room } = WORDS.number;
  const position = { x, y: y + drop };
  const fitted = useLabelInRoom({
    ...room,
    fontSize,
    text: String(learnerIndex + 1),
    x: place.x + position.x,
    y: place.y + position.y,
    bottom: place.y + bottom,
    fit: {
      slotId: `learners.${learnerIndex}.key`,
      fieldPath: ["learners", learnerIndex],
    },
  });
  return <PaintedFitText {...{ fitted, position }} />;
}
