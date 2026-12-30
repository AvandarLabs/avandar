import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { LayerKey } from "./LayerKey";
import type { Input } from "./GisLayerIntersectionTally.schema";
import type { ReactNode } from "react";

type Props = { input: Input };

/** What the map shows, the rule in words, and which line is which layer. */
export function LayerHeadings({
  input: { copy, layers, operation },
}: Readonly<Props>): ReactNode {
  const rule = operation === "intersection" ? "intersection" : "difference";
  const rooms = (["context", rule] as const).map((field, index) => {
    const y = 35 + index * 27;
    return { text: copy[field], width: 880, maxLines: 1, y, bottom: y + 8 };
  });
  const type = useRoomyType({ step: "md", rooms });
  return (
    <g>
      {(["context", rule] as const).map((field, index) => {
        return (
          <RoomyLabel
            key={field}
            {...rooms[index]}
            x={40}
            type={type}
            fit={{ slotId: `copy.${field}`, fieldPath: ["copy", field] }}
          />
        );
      })}
      <LayerKey layers={layers} />
    </g>
  );
}
