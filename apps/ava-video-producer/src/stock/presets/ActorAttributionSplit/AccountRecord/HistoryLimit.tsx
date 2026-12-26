import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ACCOUNT_CUES } from "../attributionCues.constants";
import { DIVIDER, LEDGER } from "../attributionLayout.constants";
import { PlacedWords } from "../PlacedWords";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { Input } from "../ActorAttributionSplit.schema";
import type { AttributionType } from "../useAttributionType";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  copy: Input["copy"];
  type: AttributionType["words"];
  color: string;
  ledger: TextFitContainer;
};

/** What stays true of the shared entries, and the line that closes them. */
export function HistoryLimit({
  frame,
  color,
  ledger,
  ...words
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  return (
    <g opacity={frame < ACCOUNT_CUES.history ? 0 : 1}>
      <PlacedWords {...words} field="historyLimit" container={ledger} />
      <g data-history-divider="true">
        <SteadyShape
          shape={{
            kind: "line",
            x1: LEDGER.x + DIVIDER.inset,
            y1: DIVIDER.y,
            x2: LEDGER.x + LEDGER.width - DIVIDER.inset,
            y2: DIVIDER.y,
          }}
          profile={sketch.shape}
          stroke={color}
          strokeWidth={strokeWidth}
        />
      </g>
    </g>
  );
}
