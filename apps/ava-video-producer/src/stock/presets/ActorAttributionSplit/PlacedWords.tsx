import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { WORD_ROOMS } from "./attributionLayout.constants";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./ActorAttributionSplit.schema";
import type { ReactNode } from "react";

type Props = {
  field: keyof typeof WORD_ROOMS;
  copy: Input["copy"];
  type: RoomyType;
  /** The box the words must stay in, if they stand in one. */
  container?: TextFitContainer;
};

/** One of the author's texts in the room that is kept for it. */
export function PlacedWords({
  field,
  copy,
  type: { fontSize, drop },
  container,
}: Readonly<Props>): ReactNode {
  const { y, ...room } = WORD_ROOMS[field];
  return (
    <LabelInRoom
      {...room}
      text={copy[field]}
      y={y + drop}
      fontSize={fontSize}
      fit={{ slotId: `copy.${field}`, fieldPath: ["copy", field], container }}
    />
  );
}
