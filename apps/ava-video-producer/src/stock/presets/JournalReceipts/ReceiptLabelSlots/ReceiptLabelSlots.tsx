import { JournalFitText } from "../JournalFitText";
import { useJournalLineWidth } from "../useJournalLineWidth";
import type { ReactNode } from "react";

type Props = {
  labels: ReadonlyArray<{
    text: string;
    field: string;
    y: number;
    bottom: number;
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
  const strokeWidth = useJournalLineWidth();
  return (
    <>
      {labels.map(({ field, ...label }) => {
        return (
          <JournalFitText
            key={label.y}
            {...label}
            x={8}
            width={width - 16}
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
              stroke: strokeWidth / 2,
            }}
          />
        );
      })}
    </>
  );
}
