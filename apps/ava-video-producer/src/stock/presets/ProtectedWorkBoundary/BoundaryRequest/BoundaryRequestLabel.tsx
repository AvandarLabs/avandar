import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import type { useBoundaryRequestPresentation } from "./useBoundaryRequestPresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useBoundaryRequestPresentation>,
  "input" | "position" | "scales"
>;
/** Render the boundary request label. */
export function BoundaryRequestLabel(props: Readonly<Props>): ReactNode {
  const { x, y, width, height } = props.position;
  return (
    <LabelSlots
      fits={[
        {
          slotId: "request.label",
          fieldPath: ["request", "label"],
          container: {
            left: x,
            top: y,
            width,
            height,
            radius: props.scales.corner(6),
            stroke: 0.5,
          },
        },
      ]}
      labels={[
        [
          props.input.request.label,
          props.position.x + 7,
          props.position.y + 20,
          props.position.width - 14,
          12,
          5,
        ],
      ]}
    />
  );
}
