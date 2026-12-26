import { FitText } from "../../primitives/FitText/FitText";
import type { Input } from "./ClassroomAccessRearrangement.schema";
import type { ReactNode } from "react";

type Props = { input: Input };
/** Classroom Roster for the authored scene. */
export function ClassroomRoster({ input }: Readonly<Props>): ReactNode {
  return input.learners.map((learner, index) => {
    return (
      <g key={learner.id} data-classroom-roster={learner.id}>
        <FitText
          text={String(index + 1)}
          fit={{
            slotId: `roster.${index}.index`,
            fieldPath: ["learners", index],
          }}
          x={735}
          y={142 + index * 60}
          width={24}
          fontSize={14}
          maxLines={1}
          normalizeWhitespace
        />
        <FitText
          text={learner.label}
          fit={{
            slotId: `roster.${index}.label`,
            fieldPath: ["learners", index, "label"],
          }}
          x={770}
          y={142 + index * 60}
          width={155}
          fontSize={14}
          maxLines={3}
          breakLongWords
          normalizeWhitespace
        />
      </g>
    );
  });
}
