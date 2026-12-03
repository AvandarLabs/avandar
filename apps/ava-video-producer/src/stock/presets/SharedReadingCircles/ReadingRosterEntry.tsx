import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ReadingCheckedLabel } from "./ReadingCheckedLabel";
import type { ReactNode } from "react";

type Props = { index: number };
/** Matches a fixed roster label to the number on its moving reader. */
export function ReadingRosterEntry({ index }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <>
      <ReadingCheckedLabel
        slotId={`learners.${index}.number`}
        color={tokens.color.accentAlt}
      />
      <ReadingCheckedLabel slotId={`learners.${index}.label`} />
    </>
  );
}
