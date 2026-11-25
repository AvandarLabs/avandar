import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { JournalCheckedLabel } from "./JournalCheckedLabel";
import { OPEN_CUE } from "./journalTiming";
import type { Input } from "./JournalReceipts.schema";
import type { ReactNode } from "react";

type Props = { frame: number; input: Input };
/** Supplied state legends keep pending and acknowledged meanings explicit. */
export function JournalCopy({ frame, input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  if (!input.showLabels) {
    return undefined;
  }
  const slotIds = [
    "copy.journal",
    frame < OPEN_CUE ? "copy.disconnected" : "copy.reconnected",
    "copy.pending",
    "copy.acknowledged",
    "copy.receiptPocket",
    "copy.example",
  ];
  return (
    <g>
      {slotIds.map((slotId) => {
        return (
          <JournalCheckedLabel
            key={slotId}
            slotId={slotId}
            color={tokens.color.textMuted}
          />
        );
      })}
    </g>
  );
}
