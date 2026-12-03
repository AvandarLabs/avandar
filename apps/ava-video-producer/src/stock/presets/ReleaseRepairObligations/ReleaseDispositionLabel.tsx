import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { useReleaseRepairObligationsPresentation } from "./useReleaseRepairObligationsPresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useReleaseRepairObligationsPresentation>,
  "motion" | "frame" | "isHeld" | "input"
>;
/** Render the release disposition label. */
export function ReleaseDispositionLabel({
  isHeld,
  motion,
  frame,
  input,
}: Readonly<Props>): ReactNode {
  const dispositionSlot = useStockWrappedTextSlot(
    isHeld ? "labels.held" : "labels.ready",
  );
  return (
    <g opacity={motion.reveal(frame, 91)}>
      <LabelSlots
        labels={[
          [isHeld ? input.labels.held : input.labels.ready, 60, 92, 440, 14, 2],
        ]}
        slotContexts={[dispositionSlot]}
      />
    </g>
  );
}
