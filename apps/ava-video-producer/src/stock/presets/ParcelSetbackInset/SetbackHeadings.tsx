import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { DistanceLine } from "./DistanceLine";
import { SetbackSwatch } from "./SetbackSwatch";
import type { Input } from "./ParcelSetbackInset.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  accent: string;
  /** The ID of the hatch once it is on the map. */
  hatchId: string | undefined;
};

/** What the map shows, and the distance that every side has to keep. */
export function SetbackHeadings({
  input: { copy, setback },
  accent,
  hatchId,
}: Readonly<Props>): ReactNode {
  const context = {
    text: copy.context,
    width: 880,
    maxLines: 2,
    y: 36,
    bottom: 68,
  };
  const type = useRoomyType({ step: "xl", rooms: [context] });
  return (
    <g>
      <RoomyLabel
        {...context}
        x={40}
        type={type}
        fit={{ slotId: "copy.context", fieldPath: ["copy", "context"] }}
      />
      {hatchId ? <SetbackSwatch {...{ accent, hatchId }} /> : undefined}
      <DistanceLine {...{ copy, setback }} />
    </g>
  );
}
