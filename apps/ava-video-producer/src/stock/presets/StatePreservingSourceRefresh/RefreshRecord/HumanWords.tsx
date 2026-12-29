import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { Input } from "../StatePreservingSourceRefresh.schema";
import type { ReactNode } from "react";
import { prop } from "@avandar/utils";

type Props = {
  record: Input["records"][number];
  index: number;
  /** The panel the words stand in. */
  container: TextFitContainer;
};

const COLUMNS = [
  { field: "status", x: 625 },
  { field: "assignee", x: 765 },
] as const;
/** The room of both, from the top of the panel. */
const ROOM = { y: 15, bottom: 85, width: 125, maxLines: 5 };

/** The status that people gave a case, and who of them works on it. */
export function HumanWords({
  record,
  index,
  container,
}: Readonly<Props>): ReactNode {
  const { top } = container;
  const words = COLUMNS.map(({ field, x }) => {
    const place = { y: top + ROOM.y, bottom: top + ROOM.bottom };
    return { field, x, room: { ...ROOM, ...place, text: record[field] } };
  });
  const type = useRoomyType({
    step: "3xs",
    rooms: words.map(prop("room")),
  });
  return words.map(({ field, x, room }) => {
    const slotId = `records.${index}.${field}`;
    const fieldPath = ["records", index, field];
    return (
      <RoomyLabel
        key={field}
        {...room}
        {...{ x, type }}
        card="copy"
        fit={{ slotId, fieldPath, container }}
      />
    );
  });
}
