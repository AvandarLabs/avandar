import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { StockRect } from "../../primitives/StockRect";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { useReleaseRepairObligationsPresentation } from "./useReleaseRepairObligationsPresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useReleaseRepairObligationsPresentation>,
  "motion" | "frame" | "scales" | "tokens" | "atomic" | "input"
>;
/** Render the release recipient bay. */
export function ReleaseRecipientBay({
  motion,
  frame,
  scales,
  tokens,
  atomic,
  input,
}: Readonly<Props>): ReactNode {
  const recipientSlot = useStockWrappedTextSlot("recipientLabel");
  return (
    <g opacity={motion.reveal(frame, 12)}>
      <StockRect
        data-recipient-bay="true"
        x={550}
        y={88}
        width={350}
        height={322}
        rx={scales.corner(tokens.corner.card)}
        fill="none"
        stroke={tokens.color.line}
        strokeDasharray={atomic.dash.long.join(" ")}
      />
      <LabelSlots
        labels={[[input.recipientLabel, 550, 35, 350, 16, 3]]}
        slotContexts={[recipientSlot]}
      />
    </g>
  );
}
