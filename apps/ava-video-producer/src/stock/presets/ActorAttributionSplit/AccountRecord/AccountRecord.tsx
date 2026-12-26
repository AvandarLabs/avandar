import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ACCOUNT_CUES } from "../attributionCues.constants";
import { LEDGER } from "../attributionLayout.constants";
import { PlacedWords } from "../PlacedWords";
import { HistoryLimit } from "./HistoryLimit";
import { RecordMark } from "./RecordMark";
import { RecordRow } from "./RecordRow";
import type { Input } from "../ActorAttributionSplit.schema";
import type { AttributionType } from "../useAttributionType";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  accent: string;
  type: AttributionType;
};

/**
 * The record: shared entries under their head, and own entries under theirs.
 * Rows only ever come in. None of them changes later.
 */
export function AccountRecord({
  frame,
  input,
  accent,
  type,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  const quiet = useQuietLineColor({ accent, on: "ground" });
  const radius = scales.corner(tokens.corner.card);
  const { x: left, y: top, ...size } = LEDGER;
  const ledger = { left, top, ...size, radius, stroke: strokeWidth / 2 };
  const { own, seated } = ACCOUNT_CUES;
  const words = { copy: input.copy, type: type.words };
  return (
    <g>
      <PlacedWords {...words} field="ledger" />
      <SteadyRect
        {...LEDGER}
        rx={radius}
        fill="none"
        stroke={tokens.color.line}
        strokeWidth={strokeWidth}
      />
      <PlacedWords {...words} field="shared" container={ledger} />
      <CueFadeIn {...{ frame, cue: own, last: seated }} step="reveal">
        <PlacedWords {...words} field="individual" container={ledger} />
      </CueFadeIn>
      <HistoryLimit {...{ frame, ledger, ...words }} color={quiet} />
      {input.events.map((event, index) => {
        const color = event.phase === "shared" ? quiet : accent;
        const entry = { frame, input, event, index, color };
        return (
          <g key={event.id}>
            <RecordRow {...entry} type={type} ledger={ledger} />
            <RecordMark {...entry} />
          </g>
        );
      })}
    </g>
  );
}
