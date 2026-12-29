import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { RefreshStateHeading } from "./RefreshStateHeading";
import type { Input } from "./StatePreservingSourceRefresh.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  /** Whether the source's words have replaced the old ones. */
  isApplied: boolean;
};

/** Over the source's words and over people's. */
const SIDES = { y: 60, bottom: 106, maxLines: 3 };
const DERIVED = { ...SIDES, x: 254, width: 330 };
const HUMAN = { ...SIDES, x: 610, width: 290 };
/** The caption at the foot of the stage. */
const CONTEXT = { x: 50, y: 593, bottom: 599, width: 850, maxLines: 1 };

/** Names the preserved and refreshed fields and describes the active state. */
export function RefreshHeadings({
  input: { labels, copy },
  ...state
}: Readonly<Props>): ReactNode {
  const derived = { ...DERIVED, text: labels.derived };
  const human = { ...HUMAN, text: labels.human };
  const context = { ...CONTEXT, text: copy.context };
  const sideType = useRoomyType({ step: "xs", rooms: [derived, human] });
  const contextType = useRoomyType({ step: "xs", rooms: [context] });
  return (
    <g>
      <RefreshStateHeading {...{ copy, ...state }} />
      <RoomyLabel
        {...derived}
        type={sideType}
        fit={{ slotId: "labels.derived", fieldPath: ["labels", "derived"] }}
      />
      <RoomyLabel
        {...human}
        type={sideType}
        fit={{ slotId: "labels.human", fieldPath: ["labels", "human"] }}
      />
      <RoomyLabel
        {...context}
        type={contextType}
        fit={{ slotId: "copy.context", fieldPath: ["copy", "context"] }}
      />
    </g>
  );
}
