import { HandoverCheckedLabel } from "./HandoverCheckedLabel";
import type { ReactNode } from "react";

const LABEL_SLOT_IDS = [
  "scenarioCaption",
  "participantLabels.deliveryTeam",
  "participantLabels.recipient",
  "receiptLabels.offered",
  "receiptLabels.selected",
  "receiptLabels.retained",
  "receiptLabels.teamCopy",
  "receiptLabels.recipientCopy",
] as const;

/**
 * Participant and quantity labels stay outside the physical counting corridor.
 */
export function HandoverLabels(): ReactNode {
  return (
    <g>
      {LABEL_SLOT_IDS.map((slotId) => {
        return <HandoverCheckedLabel key={slotId} slotId={slotId} />;
      })}
    </g>
  );
}
