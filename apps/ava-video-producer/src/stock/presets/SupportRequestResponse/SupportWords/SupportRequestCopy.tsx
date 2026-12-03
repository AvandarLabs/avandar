import { SketchedShape } from "../../../primitives/SketchedShape";
import { StockRect } from "../../../primitives/StockRect";
import { SupportCheckedSlot } from "../SupportCheckedSlot";
import type { useSupportWordsPresentation } from "./useSupportWordsPresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useSupportWordsPresentation>,
  "motion" | "frame" | "input" | "scales" | "tokens"
>;
/** Render the support request copy. */
export function SupportRequestCopy({
  motion,
  frame,
  input,
  scales,
  tokens,
}: Readonly<Props>): ReactNode {
  return (
    <g
      data-request-copy="true"
      opacity={
        motion.reveal(frame, 12) *
        (input.showRequestAtHold
          ? 1
          : 1 - motion.ramp(frame, 130, motion.scale(1)))
      }
    >
      <StockRect
        x={60}
        y={55}
        width={390}
        height={126}
        rx={scales.corner(tokens.corner.panel)}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
      />
      <SketchedShape
        shape={{ kind: "path", d: "M225 181 l15 18 l15 -18" }}
        profile={tokens.sketch.shape}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
      />
      <SupportCheckedSlot slotId="requestText" />
    </g>
  );
}
