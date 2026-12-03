import { JournalCheckedLabel } from "../JournalCheckedLabel";
import type { ReactNode } from "react";

type Props = {
  receiptIndex: number;
  showIdentifiers: boolean;
  accent: string;
};

/** Renders the receipt label and optional entry identifier slots. */
export function ReceiptLabelSlots({
  receiptIndex,
  showIdentifiers,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <>
      <JournalCheckedLabel slotId={`receipts.${receiptIndex}.label`} />
      {showIdentifiers ? (
        <JournalCheckedLabel
          slotId={`receipts.${receiptIndex}.entryId`}
          color={accent}
        />
      ) : undefined}
    </>
  );
}
