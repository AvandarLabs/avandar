import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { SPINE_CUES } from "./spineCues.constants";
import { SPINE_ROWS } from "./spineLayout.constants";
import { SpineLine } from "./SpineLine";
import type { Input } from "./EntitySpineAssembly.schema";
import type { ReactNode } from "react";

type Props = Pick<Input, "copy"> & { frame: number };

const COPY = { x: 50, width: 850, maxLines: 1 };
const PHASE = { ...COPY, y: 30, bottom: 40 };
const CONTEXT = { ...COPY, y: 580, bottom: 597 };
/** The width of the state as it is painted, clear of the heading. */
const PHASE_ROOM = SPINE_ROWS.valueX - COPY.x - 10;

/** The state above the records, and the example below them. */
export function EntitySpineAssemblyLabels({
  copy,
  frame,
}: Readonly<Props>): ReactNode {
  const phase = frame >= SPINE_CUES.after ? "after" : "before";
  const phases = [copy.before, copy.after].map((text) => {
    return { ...PHASE, width: PHASE_ROOM, text };
  });
  const context = { ...CONTEXT, text: copy.context };
  const type = useRoomyType({ step: "xs", rooms: [context, ...phases] });
  return (
    <>
      <SpineLine
        text={copy[phase]}
        x={PHASE.x}
        y={PHASE.y + type.drop}
        width={PHASE.width}
        room={PHASE_ROOM}
        fontSize={type.fontSize}
        fit={{ slotId: `copy.${phase}`, fieldPath: ["copy", phase] }}
      />
      <RoomyLabel
        {...context}
        type={type}
        fit={{ slotId: "copy.context", fieldPath: ["copy", "context"] }}
      />
    </>
  );
}
