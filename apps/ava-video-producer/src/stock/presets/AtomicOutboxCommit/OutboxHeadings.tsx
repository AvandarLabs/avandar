import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { OUTBOX_CARD, OUTBOX_LEFT } from "./outboxLayout.constants";
import type { Input } from "./AtomicOutboxCommit.schema";
import type { ReactNode } from "react";

type Props = Pick<Input, "copy" | "change" | "labels">;

const CONTEXT = { x: 60, y: 55, bottom: 88, width: 840, maxLines: 2 };
const RECORD = { x: 70, y: 105, bottom: 111, width: 820, maxLines: 1 };
const HALF = { y: 180, bottom: 222, width: OUTBOX_CARD.width, maxLines: 3 };

/** The example, the record it is about, and the name of each half. */
export function OutboxHeadings({
  copy: { context },
  change: { recordLabel },
  labels: { local, outbox },
}: Readonly<Props>): ReactNode {
  const contextRoom = { ...CONTEXT, text: context };
  const recordRoom = { ...RECORD, text: recordLabel };
  const localRoom = { ...HALF, x: OUTBOX_LEFT.local, text: local };
  const outboxRoom = { ...HALF, x: OUTBOX_LEFT.journal, text: outbox };
  const contextType = useRoomyType({ step: "xl", rooms: [contextRoom] });
  const recordType = useRoomyType({ step: "md", rooms: [recordRoom] });
  const halfType = useRoomyType({
    step: "md",
    rooms: [localRoom, outboxRoom],
  });
  return (
    <>
      <RoomyLabel
        {...contextRoom}
        type={contextType}
        fit={{ slotId: "copy.context", fieldPath: ["copy", "context"] }}
      />
      <RoomyLabel
        {...recordRoom}
        type={recordType}
        fit={{
          slotId: "change.recordLabel",
          fieldPath: ["change", "recordLabel"],
        }}
      />
      <RoomyLabel
        {...localRoom}
        type={halfType}
        fit={{ slotId: "labels.local", fieldPath: ["labels", "local"] }}
      />
      <RoomyLabel
        {...outboxRoom}
        type={halfType}
        fit={{ slotId: "labels.outbox", fieldPath: ["labels", "outbox"] }}
      />
    </>
  );
}
