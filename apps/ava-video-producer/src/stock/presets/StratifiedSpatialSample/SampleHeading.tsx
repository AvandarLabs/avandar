import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import type { ReactNode } from "react";

type Props = { text: string };

/** What the map shows. */
export function SampleHeading({ text }: Readonly<Props>): ReactNode {
  const room = { text, width: 880, maxLines: 2, y: 32, bottom: 60 };
  const type = useRoomyType({ step: "xl", rooms: [room] });
  return (
    <RoomyLabel
      {...room}
      x={40}
      type={type}
      fit={{ slotId: "copy.context", fieldPath: ["copy", "context"] }}
    />
  );
}
