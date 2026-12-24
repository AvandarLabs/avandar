import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { useCardInk } from "../../primitives/RoomyLabel/useCardInk";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import type { LabelRoom } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { LabelCard } from "../../primitives/RoomyLabel/useCardInk";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = LabelRoom & {
  /** The left edge of its room, or the right one if it ends there. */
  x: number;
  anchor?: "start" | "end";
  step: Parameters<typeof useRoomyType>[0]["step"];
  /** The rooms of all labels that have the same size, or none but its own. */
  group?: readonly LabelRoom[];
  /** The card it stands on, or none when it stands on the stage. */
  card?: LabelCard;
  fit: TextFitHint;
};

/** A label of the planner in the size that its whole group has room for. */
export function PlannerLabel({
  x,
  anchor,
  step,
  group,
  card,
  fit,
  ...room
}: Readonly<Props>): ReactNode {
  const { fontSize, drop } = useRoomyType({ step, rooms: group ?? [room] });
  const color = useCardInk(card);
  return (
    <LabelInRoom
      {...room}
      {...{ x, anchor, fontSize, color, fit }}
      y={room.y + drop}
    />
  );
}
