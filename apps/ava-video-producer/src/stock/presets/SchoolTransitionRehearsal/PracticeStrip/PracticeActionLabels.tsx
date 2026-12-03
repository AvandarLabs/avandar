import { SchoolRehearsalCheckedLabel } from "../SchoolRehearsalCheckedLabel";
import type { usePracticeStripPresentation } from "./usePracticeStripPresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof usePracticeStripPresentation>,
  "input" | "learnerX"
>;
/** Render the practice action labels. */
export function PracticeActionLabels({
  input,
  learnerX,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {input.stops.map((stop, index) => {
        return (
          <SchoolRehearsalCheckedLabel
            key={stop.id}
            slotId={`stops.${index}.actionLabel`}
            text={stop.actionLabel}
            liveX={learnerX - 150 + index * 160}
          />
        );
      })}
    </g>
  );
}
