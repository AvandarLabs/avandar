import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { HANDOVER_LABEL_SIZE } from "../handoverLabels.constants";
import { HandoverReceiptCopy } from "../HandoverReceiptCopy/HandoverReceiptCopy";
import type { Input } from "../RecipientConfirmedHandover.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  received: readonly number[];
  paper: string;
  ink: string;
  strokeWidth: number;
  /** Where the first copy starts. */
  left: number;
};

/** The two identical copies under their names, side by side. */
export function HandoverReceiptCopies({
  input,
  received,
  paper,
  ink,
  strokeWidth,
  left,
}: Readonly<Props>): ReactNode {
  return (["teamCopy", "recipientCopy"] as const).map((field, index) => {
    const x = left + index * 124;
    return (
      <g key={field} data-receipt-copy={field}>
        <LabelInRoom
          fit={{
            slotId: `receiptLabels.${field}`,
            fieldPath: ["receiptLabels", field],
          }}
          text={input.receiptLabels[field]}
          x={x + 4}
          y={457}
          width={120}
          bottom={503}
          fontSize={HANDOVER_LABEL_SIZE}
          maxLines={5}
        />
        <HandoverReceiptCopy
          {...{ input, x, received, paper, ink, strokeWidth }}
        />
      </g>
    );
  });
}
