import { JournalFitText } from "../JournalFitText";
import type { ReactNode } from "react";

type Props = {
  labels: ReadonlyArray<{
    text: string;
    field: string;
    y: number;
    maxLines: number;
    color?: string;
  }>;
  width: number;
  height: number;
  index: number;
  canvasOffset: { x: number; y: number };
};

const RECEIPT_TEXT_SIZE = 12;

/** Renders the labels layer with authored geometry. */
export function ReceiptLabelSlots({
  labels,
  width,
  height,
  index,
  canvasOffset,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {labels.map(({ field, ...label }) => {
        return (
          <JournalFitText
            key={label.y}
            {...label}
            x={10}
            width={width - 20}
            fontSize={RECEIPT_TEXT_SIZE}
            canvasOffset={canvasOffset}
            slotId={`receipts.${index}.${field}`}
            fieldPath={["receipts", index, field]}
            container={{
              left: 0,
              top: 0,
              width,
              height,
              radius: 0,
              stroke: 0.5,
            }}
          />
        );
      })}
    </>
  );
}
