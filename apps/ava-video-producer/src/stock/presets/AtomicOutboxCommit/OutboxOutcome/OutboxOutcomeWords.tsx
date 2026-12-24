import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import type { Input } from "../AtomicOutboxCommit.schema";
import type { OutboxState } from "../getOutboxStateFromInput";
import type { ReactNode } from "react";

type Props = Pick<Input, "labels"> & Pick<OutboxState, "isCommitted">;

const ROOM = { x: 70, y: 550, bottom: 592, width: 820, maxLines: 2 };

/** One sentence about both halves together. */
export function OutboxOutcomeWords({
  labels,
  isCommitted,
}: Readonly<Props>): ReactNode {
  const outcome = isCommitted ? "committed" : "aborted";
  const room = { ...ROOM, text: labels[outcome] };
  const type = useRoomyType({ step: "2xl", rooms: [room] });
  return (
    <RoomyLabel
      {...room}
      type={type}
      fit={{ slotId: `labels.${outcome}`, fieldPath: ["labels", outcome] }}
    />
  );
}
