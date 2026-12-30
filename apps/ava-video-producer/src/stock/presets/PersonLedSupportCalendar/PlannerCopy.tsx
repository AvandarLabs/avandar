import { PlannerLabel } from "./PlannerLabel";
import type { Input } from "./PersonLedSupportCalendar.schema";
import type { ReactNode } from "react";

/** The room for each name, over the board. */
const NAME = { width: 350, maxLines: 4, y: 34, bottom: 76 };
/** The width of the lines under the board. */
const LINE = { width: 890, maxLines: 2 };

/** Who the two people are, what the person wants, and what this shows. */
export function PlannerCopy({
  input: { people, copy },
}: Readonly<{ input: Input }>): ReactNode {
  return (
    <g>
      <PlannerLabel
        {...NAME}
        text={people.participant}
        x={106}
        step="xs"
        fit={{
          slotId: "people.participant",
          fieldPath: ["people", "participant"],
        }}
      />
      <PlannerLabel
        {...NAME}
        text={people.worker}
        x={866}
        anchor="end"
        step="xs"
        fit={{ slotId: "people.worker", fieldPath: ["people", "worker"] }}
      />
      <PlannerLabel
        {...LINE}
        text={copy.goal}
        x={36}
        y={560}
        bottom={566}
        step="md"
        fit={{ slotId: "copy.goal", fieldPath: ["copy", "goal"] }}
      />
      <PlannerLabel
        {...LINE}
        text={copy.example}
        x={36}
        y={586}
        bottom={592}
        step="xs"
        fit={{ slotId: "copy.example", fieldPath: ["copy", "example"] }}
      />
    </g>
  );
}
