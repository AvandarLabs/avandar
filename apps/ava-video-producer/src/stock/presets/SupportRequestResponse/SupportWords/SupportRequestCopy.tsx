import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { SketchedShape } from "../../../primitives/SketchedShape";
import { StockRect } from "../../../primitives/StockRect";
import {
  createSupportBubbleBox,
  createSupportBubbleLabelProps,
} from "./createSupportBubbleBox";
import type { useSupportWordsPresentation } from "./useSupportWordsPresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useSupportWordsPresentation>,
  "motion" | "frame" | "input" | "scales" | "tokens"
>;
/** Render the support request copy. */
export function SupportRequestCopy({
  input,
  frame,
  motion,
  scales,
  tokens,
}: Readonly<Props>): ReactNode {
  const container = createSupportBubbleBox({
    left: 60,
    radius: scales.corner(tokens.corner.panel),
  });
  const visibility = input.showRequestAtHold
    ? 1
    : 1 - motion.ramp(frame, 130, motion.scale(1));
  return (
    <g data-request-copy="true" opacity={motion.reveal(frame, 12) * visibility}>
      <StockRect
        x={container.left}
        y={container.top}
        width={container.width}
        height={container.height}
        rx={container.radius}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
      />
      <SketchedShape
        shape={{ kind: "path", d: "M225 181 l15 18 l15 -18" }}
        profile={tokens.sketch.shape}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
      />
      <LabelSlots
        {...createSupportBubbleLabelProps({
          text: input.requestText,
          container,
          fieldPath: ["requestText"],
        })}
      />
    </g>
  );
}
