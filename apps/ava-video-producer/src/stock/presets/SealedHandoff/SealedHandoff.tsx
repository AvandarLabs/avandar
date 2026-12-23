import { Envelope } from "./Envelope";
import { getEnvelopeOffsetFromTravel } from "./envelopeGeometry";
import { ExteriorAddress } from "./ExteriorAddress";
import { HandoffCopy } from "./HandoffCopy";
import { RecipientTray } from "./RecipientTray";
import { useHandoffPhases } from "./useHandoffPhases";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./SealedHandoff.schema";
import type { ReactNode } from "react";

/** Complete brief, exterior address and recipient-reveal policy. */
export type Props = GraphicProps & {
  input: Input;
};

/**
 * An addressed envelope closes over a readable brief, travels one shallow arc
 * to the recipient's tray, and opens there only if its recipient may open it.
 */
export function SealedHandoff({
  frame,
  input,
  accent,
  id,
}: Readonly<Props>): ReactNode {
  const { revealRule } = input;
  const phases = useHandoffPhases({ frame, revealRule });
  const canvasOffset = getEnvelopeOffsetFromTravel(phases.travel);
  return (
    <g>
      <RecipientTray />
      <g
        data-envelope-body="handoff"
        transform={`translate(${canvasOffset.x} ${canvasOffset.y})`}
      >
        <Envelope {...{ id, input, accent, phases, canvasOffset }} />
        <ExteriorAddress {...{ frame, input, canvasOffset }} />
      </g>
      <HandoffCopy state={phases.state} input={input} />
    </g>
  );
}
