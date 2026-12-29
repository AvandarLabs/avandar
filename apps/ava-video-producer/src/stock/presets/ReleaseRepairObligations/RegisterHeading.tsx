import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { REGISTER_LEFT } from "./releaseLayout.constants";
import type { ReactNode } from "react";

const ROOM = { y: 432, bottom: 438, width: 480, maxLines: 1 };

/** The name of the list, right under the place of the decision. */
export function RegisterHeading({
  text,
}: Readonly<{ text: string }>): ReactNode {
  const type = useRoomyType({ step: "3xs", rooms: [{ ...ROOM, text }] });
  return (
    <RoomyLabel
      {...ROOM}
      {...{ text, type }}
      x={REGISTER_LEFT}
      fit={{ slotId: "labels.register", fieldPath: ["labels", "register"] }}
    />
  );
}
