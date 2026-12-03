import { ClassroomCheckedLabel } from "./ClassroomCheckedLabel";
import type { Input } from "./ClassroomAccessRearrangement.schema";
import type { ReactNode } from "react";

type Props = { input: Input };
/** Classroom Roster for the authored scene. */
export function ClassroomRoster({ input }: Readonly<Props>): ReactNode {
  return input.learners.map((learner, index) => {
    return (
      <g key={learner.id} data-classroom-roster={learner.id}>
        <ClassroomCheckedLabel slotId={`roster.${index}.index`} />
        <ClassroomCheckedLabel slotId={`roster.${index}.label`} />
      </g>
    );
  });
}
