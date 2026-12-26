import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { useLabelInRoom } from "../../../primitives/LabelInRoom/useLabelInRoom";
import { ID_LINE, LABEL_ROOMS } from "../labelRooms.constants";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Landmark } from "../getLandmarksFromInput";
import type { ReactNode } from "react";

type Props = { landmark: Landmark; x: number; type: RoomyType };

/** The name of a landmark, and its ID right under it. */
export function ListWords({
  landmark: { id, label, index },
  x,
  type: { fontSize, drop },
}: Readonly<Props>): ReactNode {
  const { name, id: idRoom } = LABEL_ROOMS;
  const first = name.y + drop;
  const fitted = useLabelInRoom({
    ...{ ...name, x, fontSize },
    text: label,
    y: first,
    fit: {
      slotId: `landmarks.${index}.label`,
      fieldPath: ["landmarks", index, "label"],
    },
  });
  // Without a name the ID takes its line.
  const isNamed = label.trim() !== "";
  const under = fitted ? getLastBaselineRise(fitted) + ID_LINE * fontSize : 0;
  return (
    <g>
      <PaintedFitText fitted={fitted} />
      <LabelInRoom
        {...{ ...idRoom, x, fontSize }}
        text={id}
        y={isNamed ? first + under : first}
        fit={{
          slotId: `landmarks.${index}.id`,
          fieldPath: ["landmarks", index, "id"],
        }}
      />
    </g>
  );
}
