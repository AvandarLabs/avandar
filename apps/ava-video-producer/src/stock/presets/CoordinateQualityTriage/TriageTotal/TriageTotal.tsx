import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { TotalNumber } from "./TotalNumber";
import type { ReactNode } from "react";

type Props = { label: string; count: number };

const Y = 553;

/** How many rows were supplied, for the tallies to add up to. */
export function TriageTotal({ label, count }: Readonly<Props>): ReactNode {
  const words = { text: label, width: 350, maxLines: 3, y: Y, bottom: 596 };
  const type = useRoomyType({ step: "3xs", rooms: [words] });
  return (
    <g>
      <RoomyLabel
        {...words}
        x={480}
        type={type}
        fit={{ slotId: "labels.total", fieldPath: ["labels", "total"] }}
      />
      <TotalNumber count={count} y={Y} />
    </g>
  );
}
