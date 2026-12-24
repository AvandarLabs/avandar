import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { ONE_LINE } from "../suppressionPlaces.constants";
import { CellGate } from "./CellGate";
import type { ReactNode } from "react";

type Props = { minimum: number };

/** Between both sides, and between the lanes of the first two rows. */
const RULE = { x: 492, gateY: 290, y: 322, bottom: 330, width: 104 };

/** The rule every gate follows, under a gate that has not decided yet. */
export function ReleaseRule({ minimum }: Readonly<Props>): ReactNode {
  const { x, gateY, ...line } = RULE;
  const room = { ...line, text: `≥${minimum}`, maxLines: ONE_LINE };
  const { fontSize, drop } = useRoomyType({ step: "2xl", rooms: [room] });
  return (
    <g>
      <CellGate {...{ x, y: gateY, shut: 0.5 }} />
      <LabelInRoom
        {...{ ...room, x, fontSize }}
        y={room.y + drop}
        anchor="middle"
        fit={{ slotId: "minimum", fieldPath: ["minimum"] }}
      />
    </g>
  );
}
