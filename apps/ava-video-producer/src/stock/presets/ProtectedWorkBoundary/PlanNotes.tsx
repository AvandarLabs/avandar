import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import type { Input } from "./ProtectedWorkBoundary.schema";
import type { ReactNode } from "react";

type Props = { labels: Input["labels"] };

/** The rooms of the notes under the plan. */
const ROOM = { y: 552, maxLines: 3, bottom: 595 };
const NOTES = [
  { field: "unit", x: 50, width: 400 },
  { field: "example", x: 500, width: 410 },
] as const;

/** What a block stands for, and that the plan is an example. */
export function PlanNotes({ labels }: Readonly<Props>): ReactNode {
  const { fontSize, drop } = useRoomyType({
    step: "xs",
    rooms: NOTES.map(({ field, width }) => {
      return { ...ROOM, width, text: labels[field] };
    }),
  });
  return NOTES.map(({ field, x, width }) => {
    return (
      <LabelInRoom
        key={field}
        {...{ ...ROOM, x, width, fontSize }}
        y={ROOM.y + drop}
        text={labels[field]}
        fit={{ slotId: `labels.${field}`, fieldPath: ["labels", field] }}
      />
    );
  });
}
