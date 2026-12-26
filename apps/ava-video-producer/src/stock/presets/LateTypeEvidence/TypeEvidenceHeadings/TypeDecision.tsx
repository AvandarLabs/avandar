import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { EVIDENCE_CUES } from "../evidenceCues.constants";
import { COLUMN } from "../evidenceLayout.constants";
import { HEADING_ROOMS } from "../useHeadingType";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "../LateTypeEvidence.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; type: RoomyType };

/** What is done about the word, in its own place over the result. */
export function TypeDecision({
  input: { labels, policy },
  frame,
  type,
}: Readonly<Props>): ReactNode {
  const name = policy === "widen-to-text" ? "text" : "review";
  return (
    <CueFadeIn
      frame={frame}
      cue={EVIDENCE_CUES.decision}
      last={EVIDENCE_CUES.decisionRead}
      step="reveal"
    >
      <RoomyLabel
        {...{ ...HEADING_ROOMS.verdict, text: labels[name], type }}
        x={COLUMN.result}
        fit={{ slotId: `labels.${name}`, fieldPath: ["labels", name] }}
      />
    </CueFadeIn>
  );
}
