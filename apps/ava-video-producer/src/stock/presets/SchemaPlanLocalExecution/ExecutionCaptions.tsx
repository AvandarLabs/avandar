import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { PLAN_CUES } from "./planCues.constants";
import type { Input } from "./SchemaPlanLocalExecution.schema";
import type { ReactNode } from "react";

type Props = Pick<Input, "boundaryLabels" | "copy"> & { frame: number };

const NAMES = {
  local: { x: 40, y: 30, bottom: 90, width: 520, maxLines: 3 },
  remote: { x: 630, y: 30, bottom: 90, width: 286, maxLines: 4 },
};
const NOTES = {
  context: { x: 40, y: 566, bottom: 574, width: 880, maxLines: 1 },
  phase: { x: 40, y: 588, bottom: 597, width: 880, maxLines: 1 },
};

/** The names of both sides, and the notes below them. */
export function ExecutionCaptions({
  boundaryLabels,
  copy,
  frame,
}: Readonly<Props>): ReactNode {
  const phase = frame >= PLAN_CUES.result ? "after" : "before";
  const names = (["local", "remote"] as const).map((side) => {
    return { ...NAMES[side], text: boundaryLabels[side], side };
  });
  const nameType = useRoomyType({ step: "xl", rooms: names });
  const noteType = useRoomyType({
    step: "xs",
    rooms: [
      { ...NOTES.context, text: copy.context },
      { ...NOTES.phase, text: copy.before },
      { ...NOTES.phase, text: copy.after },
    ],
  });
  return (
    <>
      {names.map(({ side, ...name }) => {
        const fieldPath = ["boundaryLabels", side];
        const fit = { slotId: `boundaryLabels.${side}`, fieldPath };
        return <RoomyLabel key={side} {...name} type={nameType} fit={fit} />;
      })}
      <RoomyLabel
        {...NOTES.context}
        text={copy.context}
        type={noteType}
        fit={{ slotId: "copy.context", fieldPath: ["copy", "context"] }}
      />
      <RoomyLabel
        {...NOTES.phase}
        text={copy[phase]}
        type={noteType}
        fit={{ slotId: `copy.${phase}`, fieldPath: ["copy", phase] }}
      />
    </>
  );
}
