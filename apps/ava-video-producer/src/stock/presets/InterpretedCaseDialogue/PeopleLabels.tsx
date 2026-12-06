import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import type { Input } from "./InterpretedCaseDialogue.schema";
import type { ReactNode } from "react";

/** Paints people labels at its authored placement. */
export function PeopleLabels({ input }: Readonly<{ input: Input }>): ReactNode {
  return (
    <LabelSlots
      fits={[
        {
          slotId: "people.participant",
          fieldPath: ["people", "participant"],
        },
        { slotId: "people.worker", fieldPath: ["people", "worker"] },
        {
          slotId: "people.interpreter",
          fieldPath: ["people", "interpreter"],
        },
      ]}
      labels={[
        [input.people.participant, 48, 550, 280, 12, 3],
        [input.people.worker, 650, 550, 280, 12, 3],
        [input.people.interpreter, 330, 550, 300, 12, 3],
      ]}
    />
  );
}
