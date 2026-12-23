import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import type { Input } from "./SchemaPlanLocalExecution.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };

/** Samples the outbound boundary labels for the current authored frame. */
function _getOutboundBoundaryLabels({
  input,
  frame,
}: Readonly<Props>): NonNullable<Parameters<typeof LabelSlots>[0]["labels"]> {
  return frame >= 55
    ? [[input.boundaryLabels.outbound, 640, 284, 268, 14, 3]]
    : [];
}

function _getCaptionFits(phaseField: "before" | "after") {
  return [
    {
      slotId: "boundaryLabels.local",
      fieldPath: ["boundaryLabels", "local"],
    },
    {
      slotId: "boundaryLabels.remote",
      fieldPath: ["boundaryLabels", "remote"],
    },
    { slotId: "copy.context", fieldPath: ["copy", "context"] },
    { slotId: `copy.${phaseField}`, fieldPath: ["copy", phaseField] },
    {
      slotId: "boundaryLabels.outbound",
      fieldPath: ["boundaryLabels", "outbound"],
    },
    {
      slotId: "boundaryLabels.inbound",
      fieldPath: ["boundaryLabels", "inbound"],
    },
  ];
}

/**
 * Authored boundary and phase copy preserves the actual planning distinction.
 */
export function ExecutionCaptions({
  input,
  frame,
}: Readonly<Props>): ReactNode {
  const phaseField = frame >= 140 ? "after" : "before";
  return (
    <LabelSlots
      fits={_getCaptionFits(phaseField)}
      labels={[
        [input.boundaryLabels.local, 40, 30, 520, 18, 3],
        [input.boundaryLabels.remote, 630, 30, 286, 18, 4],
        [input.copy.context, 40, 566, 880, 14, 1],
        [input.copy[phaseField], 40, 588, 880, 14, 1],
        ..._getOutboundBoundaryLabels({ input, frame }),
        ...(frame >= 56
          ? [
              [input.boundaryLabels.inbound, 640, 222, 268, 14, 3] as [
                string,
                number,
                number,
                number,
                14,
                number,
              ],
            ]
          : []),
      ]}
    />
  );
}
