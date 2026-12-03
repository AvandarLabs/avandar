import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ReceiptLabelSlots } from "./ReceiptLabelSlots/ReceiptLabelSlots";
import type { Input } from "./JournalReceipts.schema";
import type { ReactNode } from "react";

type Props = {
  receiptIndex: number;
  input: Input;
  accent: string;
  width: number;
};
/** Receipt wording and identity remain readable on the registered half. */
export function ReceiptText({
  receiptIndex,
  input,
  accent,
  width,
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
  return (
    <g>
      <ReceiptLabelSlots
        receiptIndex={receiptIndex}
        showIdentifiers={input.showIdentifiers}
        accent={accent}
      />
    </g>
  );
}
