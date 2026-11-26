import { SchoolRehearsalCheckedLabel } from "../SchoolRehearsalCheckedLabel";
import type { usePracticeStripPresentation } from "./usePracticeStripPresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof usePracticeStripPresentation>,
  "input" | "learnerX"
>;
/** Render the practice action labels. */
export function PracticeActionLabels(props: Readonly<Props>): ReactNode {
  return (
    <g>
      {props.input.stops.map((stop, index) => {
        return (
          <SchoolRehearsalCheckedLabel
            key={stop.id}
            slotId={`stops.${index}.actionLabel`}
            text={stop.actionLabel}
            liveX={props.learnerX - 150 + index * 160}
          />
        );
      })}
    </g>
  );
}
