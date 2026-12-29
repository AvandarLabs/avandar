import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getNotchedPath } from "./getNotchedPath";
import { PocketLip } from "./PocketLip";
import { ReceiptText } from "./ReceiptText";
import { useJournalLineWidth } from "./useJournalLineWidth";
import { useReceiptPose } from "./useReceiptPose";
import type { Input } from "./JournalReceipts.schema";
import type { ReactNode } from "react";

type Props = {
  receipt: Input["receipts"][number];
  index: number;
  input: Input;
  frame: number;
  departAt: number;
  accent: string;
  id: string;
};

/**
 * A receipt comes out of the pocket's mouth as a compact ticket, docks in the
 * notch of the one note it names, and opens there to its full size.
 */
export function ReceiptHalf({
  accent,
  id,
  ...drawing
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useJournalLineWidth();
  const { box, place, wordsOpacity } = useReceiptPose(drawing);
  const { receipt, index, input, frame, departAt } = drawing;
  if (frame < departAt) {
    return undefined;
  }
  const { x, y, width, height } = box;
  const direction = input.foldDirection;
  return (
    <PocketLip
      id={`${id}-receipt-${index}`}
      foldDirection={direction}
      right={x + width}
    >
      <g
        data-receipt={receipt.entryId}
        data-target-x={place.x}
        data-target-y={place.y}
        transform={`translate(${x} ${y})`}
      >
        <SteadyShape
          shape={{
            kind: "path",
            d: getNotchedPath({ width, height, direction }),
          }}
          profile={tokens.sketch.shape}
          fill={tokens.color.elevated}
          stroke={accent}
          strokeWidth={strokeWidth}
        />
        <ReceiptText
          {...{ receipt, input, accent, index, place }}
          opacity={wordsOpacity}
        />
      </g>
    </PocketLip>
  );
}
