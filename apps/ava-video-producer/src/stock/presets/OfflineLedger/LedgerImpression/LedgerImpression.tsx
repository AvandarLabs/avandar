import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getEntrySchedule } from "../offlineLedgerScheduleHelpers";
import { useLedgerLine } from "../useLedgerLine";
import { LedgerImpressionLocalImpression } from "./LedgerImpressionLocalImpression";
import type { ReactNode } from "react";

type Props = {
  entryId: string;
  index: number;
  frame: number;
  accent: string;
  isVisible: boolean;
};

/**
 * A shallow engraved impression remains after its matching entry is written.
 * It has settled on its schedule cue, one frame after the row's mark
 * confirms, and is absent on every earlier frame.
 */
export function LedgerImpression({
  entryId,
  index,
  frame,
  accent,
  isVisible,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const writingWidth = useLedgerLine("writing");
  const { impressionAt } = getEntrySchedule(index);
  if (!isVisible || frame < impressionAt) {
    return undefined;
  }
  return (
    <LedgerImpressionLocalImpression
      entryId={entryId}
      index={index}
      accent={accent}
      atomic={atomic}
      tokens={tokens}
      writingWidth={writingWidth}
      impression={1}
    />
  );
}
