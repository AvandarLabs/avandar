import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HANDOVER_LABEL_SIZE } from "../handoverLabels.constants";
import { AcknowledgementMark } from "./AcknowledgementMark";
import { type Props } from "./HandoverAcknowledgementShared.types";
import type { ReactNode } from "react";

/** Three wide initials reach under the words, so they get their own line. */
const ABOVE_INITIALS = 406;

/**
 * The authored mark acknowledges the counted list after physical selection
 * ends.
 */
export function HandoverAcknowledgement({
  input,
  frame,
  accent,
  container,
  confirmedAt,
  ink,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <g
      opacity={getSteadyProgress({
        frame,
        // Under way on the cue frame, so the mark shows at once.
        from: confirmedAt - 2,
        to: Math.min(126, confirmedAt + motion.reveal.duration),
        easing: motion.reveal.easing,
      })}
      data-acknowledgement={input.acknowledgementMark}
    >
      <LabelInRoom
        fit={{
          slotId: "receiptLabels.acknowledgement",
          fieldPath: ["receiptLabels", "acknowledgement"],
          container,
        }}
        text={input.receiptLabels.acknowledgement}
        x={705}
        y={369}
        bottom={input.acknowledgementMark === "initials" ? ABOVE_INITIALS : 430}
        width={173}
        fontSize={HANDOVER_LABEL_SIZE}
        maxLines={6}
        color={ink}
      />
      <AcknowledgementMark
        input={input}
        accent={accent}
        container={container}
        ink={ink}
      />
    </g>
  );
}
