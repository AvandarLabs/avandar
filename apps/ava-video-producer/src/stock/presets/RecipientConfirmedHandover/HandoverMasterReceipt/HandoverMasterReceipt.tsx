import { HandoverAcknowledgement } from "../HandoverAcknowledgement/HandoverAcknowledgement";
import { HandoverReceiptHeading } from "../HandoverReceiptHeading";
import { HandoverReceiptRow } from "../HandoverReceiptRow";
import { MasterReceiptPaper } from "./MasterReceiptPaper";
import type { HandoverReceiptLook } from "../handoverLook/handoverReceiptLook.types";
import type { Input } from "../RecipientConfirmedHandover.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  received: readonly number[];
  confirmedAt: number;
  look: HandoverReceiptLook;
};

/** Draws the live count list and its single acknowledgement. */
export function HandoverMasterReceipt({
  look,
  input,
  frame,
  received,
  confirmedAt,
}: Readonly<Props>): ReactNode {
  const { ink, countInk, container } = look;
  return (
    <>
      <MasterReceiptPaper {...look} />
      <HandoverReceiptHeading
        heading={input.receiptLabels.heading}
        {...{ container, ink }}
      />
      {input.contents.map((content, index) => {
        return (
          <HandoverReceiptRow
            key={content.id}
            {...{
              content,
              received: received[index],
              index,
              container,
              ink,
              countInk,
            }}
          />
        );
      })}
      {frame >= confirmedAt ? (
        <HandoverAcknowledgement
          {...{ input, frame, accent: countInk, container, confirmedAt, ink }}
        />
      ) : null}
    </>
  );
}
