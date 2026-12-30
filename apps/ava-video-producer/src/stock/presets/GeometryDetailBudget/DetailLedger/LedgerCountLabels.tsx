import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { VertexMark } from "../VertexMark";
import type { Input } from "../GeometryDetailBudget.schema";
import type { ReactNode } from "react";

type Props = { labels: Input["labels"]; accent: string };

const FIELDS = [
  { field: "kept", y: 206 },
  { field: "removed", y: 270 },
] as const;

/** What each count counts, with the sign of its points beside the figure. */
export function LedgerCountLabels({
  labels,
  accent,
}: Readonly<Props>): ReactNode {
  const rooms = FIELDS.map(({ field, y }) => {
    return { text: labels[field], width: 340, maxLines: 3, y, bottom: y + 47 };
  });
  const type = useRoomyType({ step: "md", rooms });
  return FIELDS.map(({ field, y }, index) => {
    return (
      <g key={field}>
        <RoomyLabel
          {...rooms[index]}
          x={480}
          type={type}
          fit={{ slotId: `labels.${field}`, fieldPath: ["labels", field] }}
        />
        <VertexMark x={904} y={y - 4} state={field} accent={accent} />
      </g>
    );
  });
}
