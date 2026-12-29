import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { HistoryReceipt } from "./HistoryReceipt";
import type { Input } from "./ReferralConsentWithdrawal.schema";
import type { ReactNode } from "react";
/** Inputs for SharingHistory. */
type Props = { input: Input };
/** Prior sharing receipts remain unchanged through withdrawal. */
export function SharingHistory({ input }: Readonly<Props>): ReactNode {
  return (
    <g data-history="retained">
      <LabelSlots
        fits={[{ slotId: "labels.history", fieldPath: ["labels", "history"] }]}
        labels={[[input.labels.history, 48, 518, 864, 14, 1]]}
      />
      {input.priorRecords.map((record, index) => {
        return <HistoryReceipt key={record.id} record={record} index={index} />;
      })}
    </g>
  );
}
