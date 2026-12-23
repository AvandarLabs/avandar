import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import type { useReleaseRepairObligationsPresentation } from "./useReleaseRepairObligationsPresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useReleaseRepairObligationsPresentation>,
  "motion" | "frame" | "isHeld" | "input"
>;
/** Render the release disposition label. */
export function ReleaseDispositionLabel(props: Readonly<Props>): ReactNode {
  const field = props.isHeld ? "held" : "ready";
  return (
    <g opacity={props.motion.reveal(props.frame, 91)}>
      <LabelSlots
        fits={[{ slotId: `labels.${field}`, fieldPath: ["labels", field] }]}
        labels={[[props.input.labels[field], 60, 92, 440, 14, 2]]}
      />
    </g>
  );
}
