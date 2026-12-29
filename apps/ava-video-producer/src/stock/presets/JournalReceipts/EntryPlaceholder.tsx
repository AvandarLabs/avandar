import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useJournalLineWidth } from "./useJournalLineWidth";
import type { Input } from "./JournalReceipts.schema";
import type { ReactNode } from "react";

type Props = { foldDirection: Input["foldDirection"] };

/** Lines in place of a note's words, while it is folded or without labels. */
export function EntryPlaceholder({
  foldDirection,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useJournalLineWidth();
  return (
    <SteadyShape
      shape={{
        kind: "path",
        d:
          foldDirection === "horizontal"
            ? "M12 36 h96 M12 48 h70"
            : "M12 25 h220 M12 36 h160",
      }}
      profile={tokens.sketch.shape}
      stroke={tokens.color.inactive}
      strokeWidth={strokeWidth}
    />
  );
}
