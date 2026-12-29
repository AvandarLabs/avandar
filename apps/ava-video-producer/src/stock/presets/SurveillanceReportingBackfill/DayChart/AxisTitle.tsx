import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { AXIS_TITLE, CHART } from "../backfillPlaces.constants";
import type { ReactNode } from "react";

type Props = {
  text: string;
  /** The lowest that a name of a day over it reaches. */
  top: number;
};

/** What the days are, centered under their names. */
export function AxisTitle({ text, top }: Readonly<Props>): ReactNode {
  const { drop: gap, maxLines, bottom } = AXIS_TITLE;
  const room = { text, maxLines, bottom, width: CHART.width, y: top + gap };
  const { fontSize, drop } = useRoomyType({ step: "3xs", rooms: [room] });
  return (
    <LabelInRoom
      {...{ ...room, fontSize }}
      x={CHART.x + CHART.width / 2}
      y={room.y + drop}
      anchor="middle"
      fit={{ slotId: "copy.axis", fieldPath: ["copy", "axis"] }}
    />
  );
}
