import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import type { Input } from "./CoordinateQualityTriage.schema";
import type { ReactNode } from "react";

type Props = { copy: Input["copy"] };

const CONTEXT = { width: 880, maxLines: 2, y: 34, bottom: 44 } as const;
const SIDES = { maxLines: 3, y: 66, bottom: 103 } as const;

/** What the picture is about, and what each of its two sides shows. */
export function TriageHeadings({ copy }: Readonly<Props>): ReactNode {
  const context = { ...CONTEXT, text: copy.context };
  const before = { ...SIDES, text: copy.before, width: 440 };
  const after = { ...SIDES, text: copy.after, width: 390 };
  const contextType = useRoomyType({ step: "md", rooms: [context] });
  const type = useRoomyType({ step: "xs", rooms: [before, after] });
  return (
    <g>
      <RoomyLabel
        {...context}
        x={40}
        type={contextType}
        fit={{ slotId: "copy.context", fieldPath: ["copy", "context"] }}
      />
      <RoomyLabel
        {...before}
        {...{ x: 480, type }}
        fit={{ slotId: "copy.before", fieldPath: ["copy", "before"] }}
      />
      <RoomyLabel
        {...after}
        {...{ x: 40, type }}
        fit={{ slotId: "copy.after", fieldPath: ["copy", "after"] }}
      />
    </g>
  );
}
