import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ReceiptLabelSlots } from "./ReceiptLabelSlots/ReceiptLabelSlots";
import type { Input } from "./JournalReceipts.schema";
import type { ReactNode } from "react";

type Props = {
  receipt: Input["receipts"][number];
  input: Input;
  accent: string;
  width: number;
  height: number;
  index: number;
  canvasOffset: { x: number; y: number };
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
      y: 18,
      maxLines: horizontal ? 4 : 2,
      color: undefined,
    },
    ...(input.showIdentifiers
      ? [
          {
            field: "entryId",
            text: receipt.entryId,
            y: horizontal ? 84 : 46,
            maxLines: 2,
            color: accent,
          },
        ]
      : []),
  ];
}

/** Receipt wording and identity remain readable on the registered half. */
export function ReceiptText({
  receipt,
  input,
  accent,
  width,
  height,
  index,
  canvasOffset,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  if (!input.showLabels) {
    return (
      <SketchedShape
        shape={{
          kind: "path",
          d: `M12 18 h${width - 26} M12 30 h${width - 52}`,
        }}
        profile={tokens.sketch.shape}
        stroke={accent}
      />
    );
  }
  const labels = _createReceiptLabels({ receipt, input, accent });
  return (
    <g>
      <ReceiptLabelSlots {...{ labels, width, height, index, canvasOffset }} />
    </g>
  );
}
