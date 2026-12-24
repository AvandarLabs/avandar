import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { RemedyActions } from "./RemedyActions/RemedyActions";
import { RemedyObject } from "./RemedyObject";
import { RemedyPeople } from "./RemedyPeople";
import { RemedyResponse } from "./RemedyResponse";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./GrievanceRemedyRetest.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };
/** Repair, participant operation and acceptance remain independent facts. */
export function GrievanceRemedyRetest({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <g
      data-complaint-state={
        frame >= 120 && input.participantResponse === "accepted"
          ? "closed"
          : "open"
      }
    >
      <LabelSlots
        fits={[
          { slotId: "labels.example", fieldPath: ["labels", "example"] },
          {
            slotId: "people.participant",
            fieldPath: ["people", "participant"],
          },
          { slotId: "people.worker", fieldPath: ["people", "worker"] },
          { slotId: "object.label", fieldPath: ["object", "label"] },
        ]}
        labels={[
          [input.labels.example, 48, 38, 864, 18, 1],
          [input.people.participant, 48, 130, 300, 14, 3],
          [input.people.worker, 612, 130, 300, 14, 3],
          [input.object.label, 350, 165, 260, 16, 3],
        ]}
      />
      <RemedyPeople frame={frame} input={input} accent={accent} />
      <RemedyObject frame={frame} input={input} accent={accent} />
      <RemedyActions frame={frame} input={input} accent={accent} />
      <RemedyResponse frame={frame} input={input} accent={accent} />
    </g>
  );
}
