import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import type { ReactNode } from "react";

const CLOSING = {
  y: 572,
  bottom: 594,
  width: 840,
  maxLines: 2,
  anchor: "middle",
} as const;

/** The line that closes the example. */
export function ClosingLabel({ text }: Readonly<{ text: string }>): ReactNode {
  const closing = { ...CLOSING, text };
  const type = useRoomyType({ step: "xs", rooms: [closing] });
  return (
    <RoomyLabel
      {...closing}
      x={480}
      type={type}
      fit={{ slotId: "closingLabel", fieldPath: ["closingLabel"] }}
    />
  );
}
