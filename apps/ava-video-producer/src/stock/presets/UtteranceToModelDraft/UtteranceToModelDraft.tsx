import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DraftModel } from "./DraftModel/DraftModel";
import { DraftReview } from "./DraftReview";
import { getUtteranceDraftTextSlots } from "./getUtteranceDraftTextSlots/getUtteranceDraftTextSlots";
import { SourceSentence } from "./SourceSentence/SourceSentence";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./UtteranceToModelDraft.schema";
import type { ReactNode } from "react";
/** Frame-driven authored mapping and supplied review state. */
export type Props = GraphicProps & { input: Input };
/** Lifts authored phrase copies without changing their source sentence. */
export function UtteranceToModelDraft({
  frame,
  input,
  accent,
  background,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const ground = background ?? tokens.color.ground;
  const slots = getUtteranceDraftTextSlots({
    input,
    theme,
    canvas: { width: 960, height: 600 },
  });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <DraftModel frame={frame} input={input} accent={accent} />
        <rect
          data-draft-caption-backing="true"
          x={44}
          y={208}
          width={896}
          height={48}
          fill={ground}
        />
        <CheckedLabels
          slots={slots}
          ids={["copy.source", "copy.draft", "copy.example"]}
        />
        <SourceSentence
          frame={frame}
          input={input}
          accent={accent}
          background={ground}
        />
        <DraftReview frame={frame} input={input} accent={accent} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
