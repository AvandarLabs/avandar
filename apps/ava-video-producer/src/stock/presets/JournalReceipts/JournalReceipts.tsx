import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { JournalCopy } from "./JournalCopy";
import { JournalPocket } from "./JournalPocket";
import { JournalSpine } from "./JournalSpine";
import { JournalTab } from "./JournalTab/JournalTab";
import { getDepartures, getEmptiedAt } from "./journalTimingHelpers";
import { ReceiptHalf } from "./ReceiptHalf";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./JournalReceipts.schema";
import type { ReactNode } from "react";

/** Complete receipt-controlled journal input. */
export type Props = GraphicProps & { input: Input };

/**
 * A retained accordion journal closes only obligations matched by authored
 * receipts.
 */
export function JournalReceipts({
  frame,
  input,
  accent,
  id,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const departures = getDepartures({
    numReceipts: input.receipts.length,
    motion,
  });
  const emptiedAt = getEmptiedAt(departures);
  return (
    <g data-fold-direction={input.foldDirection}>
      <JournalSpine />
      <JournalPocket
        foldDirection={input.foldDirection}
        isEmptied={emptiedAt !== undefined && frame >= emptiedAt}
      />
      <circle cx={70} cy={128} r={5} fill={tokens.color.highlight} />
      <circle cx={520} cy={128} r={5} fill={accent} />
      {input.entries.map((entry, index) => {
        return (
          <JournalTab
            key={entry.id}
            {...{ entry, index, input, frame, accent, departures }}
          />
        );
      })}
      {input.receipts.map((receipt, index) => {
        return (
          <ReceiptHalf
            key={receipt.entryId}
            {...{ receipt, index, input, frame, accent, id }}
            departAt={departures[index]}
          />
        );
      })}
      <JournalCopy {...{ frame, input }} />
    </g>
  );
}
