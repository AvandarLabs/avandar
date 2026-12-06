import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import type { usePracticeStripPresentation } from "./usePracticeStripPresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof usePracticeStripPresentation>,
  "input" | "learnerX" | "scales"
>;
/** Render the practice action labels. */
export function PracticeActionLabels(props: Readonly<Props>): ReactNode {
  return (
    <LabelSlots
      fits={props.input.stops.map((_stop, index) => {
        return {
          slotId: `stops.${index}.actionLabel`,
          fieldPath: ["stops", index, "actionLabel"],
          container: {
            left: props.learnerX - 160,
            top: 430,
            width: 320,
            height: 100,
            radius: props.scales.corner(5),
            stroke: 0.5,
          },
        };
      })}
      labels={props.input.stops.map((stop, index) => {
        return [
          stop.actionLabel,
          props.learnerX - 150 + index * 160,
          450,
          140,
          12,
          5,
        ];
      })}
    />
  );
}
