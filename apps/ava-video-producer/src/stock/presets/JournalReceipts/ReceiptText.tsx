import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ReceiptLabelSlots } from "./ReceiptLabelSlots/ReceiptLabelSlots";
import { useJournalLineWidth } from "./useJournalLineWidth";
import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./JournalReceipts.schema";
import type { ReactNode } from "react";

type Props = {
  receipt: Input["receipts"][number];
  input: Input;
  accent: string;
  index: number;
  /** The receipt's place on the stage, once it is open. */
  place: StockTextRectangle;
  opacity: number;
};

function _createReceiptLabels({
  receipt,
  input,
  accent,
}: Readonly<Pick<Props, "receipt" | "input" | "accent">>) {
  const horizontal = input.foldDirection === "horizontal";
  return [
    {
      field: "label",
      text: receipt.label,
      y: horizontal ? 16 : 18,
      bottom: horizontal ? 61 : 33,
      maxLines: horizontal ? 4 : 2,
      color: undefined,
    },
    ...(input.showIdentifiers
      ? [
          {
            field: "entryId",
            text: receipt.entryId,
            y: horizontal ? 77 : 46,
            bottom: horizontal ? 93 : 58,
            maxLines: 2,
            color: accent,
          },
        ]
      : []),
  ];
}

/**
 * Receipt wording and identity, readable on the opened receipt. A receipt on
 * its way is too small for words and has none.
 */
export function ReceiptText({
  receipt,
  input,
  accent,
  place,
  index,
  opacity,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useJournalLineWidth();
  if (opacity === 0) {
    return undefined;
  }
  const { width, height } = place;
  if (!input.showLabels) {
    return (
      <g opacity={opacity}>
        <SteadyShape
          shape={{
            kind: "path",
            d: `M12 18 h${width - 26} M12 30 h${width - 52}`,
          }}
          profile={tokens.sketch.shape}
          stroke={accent}
          strokeWidth={strokeWidth}
        />
      </g>
    );
  }
  const labels = _createReceiptLabels({ receipt, input, accent });
  return (
    <g opacity={opacity}>
      <ReceiptLabelSlots
        {...{ labels, width, height, index }}
        canvasOffset={place}
      />
    </g>
  );
}
