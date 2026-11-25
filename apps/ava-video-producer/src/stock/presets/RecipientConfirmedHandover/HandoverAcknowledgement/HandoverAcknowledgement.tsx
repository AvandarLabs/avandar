import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HandoverCheckedLabel } from "../HandoverCheckedLabel";
import { AcknowledgementMark } from "./AcknowledgementMark";
import { type Props } from "./HandoverAcknowledgementShared.types";
import type { ReactNode } from "react";
/**
 * The authored mark acknowledges the counted list after physical selection
 * ends.
 */
export function HandoverAcknowledgement({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <g
      opacity={motion.reveal(frame, 114)}
      data-acknowledgement={input.acknowledgementMark}
    >
      <HandoverCheckedLabel slotId="receiptLabels.acknowledgement" />
      <AcknowledgementMark input={input} accent={accent} />
    </g>
  );
}
