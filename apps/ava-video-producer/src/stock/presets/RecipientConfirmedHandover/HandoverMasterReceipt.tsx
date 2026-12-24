import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { HandoverAcknowledgement } from "./HandoverAcknowledgement/HandoverAcknowledgement";
import { HandoverReceiptHeading } from "./HandoverReceiptHeading";
import { HandoverReceiptRow } from "./HandoverReceiptRow";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./RecipientConfirmedHandover.schema";
import type { ReactNode } from "react";

/** The master paper and ink, shared with the two copies. */
export type HandoverReceiptLook = {
  paper: string;
  ink: string;
  countInk: string;
  strokeWidth: number;
  container: TextFitContainer;
  line: string;
};

type Props = {
  input: Input;
  frame: number;
  received: readonly number[];
  confirmedAt: number;
  look: HandoverReceiptLook;
};

function _renderPaper({
  paper,
  strokeWidth,
  container,
  line,
}: Readonly<HandoverReceiptLook>): ReactNode {
  return (
    <SteadyRect
      data-master-receipt
      {...{
        x: container.left,
        y: container.top,
        width: container.width,
        height: container.height,
        rx: container.radius,
        fill: paper,
        stroke: line,
        strokeWidth,
      }}
    />
  );
}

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
      {_renderPaper(look)}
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
