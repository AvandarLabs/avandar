import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import type { Input } from "./CatchmentUnionGaps.schema";
import type { ReactNode } from "react";

type Props = { copy: Input["copy"] };

/** What the map shows, and the rule for homes in more than one area. */
export function CatchmentHeadings({ copy }: Readonly<Props>): ReactNode {
  const context = {
    text: copy.context,
    width: 880,
    maxLines: 2,
    y: 36,
    bottom: 68,
  };
  const rule = {
    text: copy.overlap,
    width: 880,
    maxLines: 1,
    y: 469,
    bottom: 474,
  };
  const contextType = useRoomyType({ step: "xl", rooms: [context] });
  const ruleType = useRoomyType({ step: "3xs", rooms: [rule] });
  return (
    <g>
      <RoomyLabel
        {...context}
        x={40}
        type={contextType}
        fit={{ slotId: "copy.context", fieldPath: ["copy", "context"] }}
      />
      <RoomyLabel
        {...rule}
        x={40}
        type={ruleType}
        fit={{ slotId: "copy.overlap", fieldPath: ["copy", "overlap"] }}
      />
    </g>
  );
}
