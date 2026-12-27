import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import type { Input } from "./GeometryDetailBudget.schema";
import type { ReactNode } from "react";

const CONTEXT_ROOM = { width: 880, maxLines: 2, y: 34, bottom: 60 };
const SIDE_ROOM = { width: 400, maxLines: 3, y: 78, bottom: 124 };

/** What the graphic is about, and what stands on each of its sides. */
export function DetailHeadings({ copy }: Pick<Input, "copy">): ReactNode {
  const context = { ...CONTEXT_ROOM, text: copy.context };
  const contextType = useRoomyType({ step: "md", rooms: [context] });
  const sides = (["before", "after"] as const).map((field) => {
    return { ...SIDE_ROOM, text: copy[field], field };
  });
  const sideType = useRoomyType({ step: "xs", rooms: sides });
  return (
    <g>
      <RoomyLabel
        {...context}
        x={40}
        type={contextType}
        fit={{ slotId: "copy.context", fieldPath: ["copy", "context"] }}
      />
      {sides.map(({ field, ...side }, index) => {
        return (
          <RoomyLabel
            key={field}
            {...side}
            x={index ? 480 : 40}
            type={sideType}
            fit={{ slotId: `copy.${field}`, fieldPath: ["copy", field] }}
          />
        );
      })}
    </g>
  );
}
