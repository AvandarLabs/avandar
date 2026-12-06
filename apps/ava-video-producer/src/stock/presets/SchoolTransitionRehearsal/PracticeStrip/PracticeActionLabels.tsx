import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import type { usePracticeStripPresentation } from "./usePracticeStripPresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof usePracticeStripPresentation>,
  "input" | "learnerX" | "strip"
>;
/** Fits practice actions inside the rectangle painted by PracticeStrip. */
export function PracticeActionLabels(props: Readonly<Props>): ReactNode {
  const { x, y, width, height, rx } = props.strip;
  return (
    <LabelSlots
      fits={props.input.stops.map((_stop, index) => {
        return {
          slotId: `stops.${index}.actionLabel`,
          fieldPath: ["stops", index, "actionLabel"],
          container: {
            left: x,
            top: y,
            width,
            height,
            radius: rx,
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
