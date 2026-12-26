import { FitText } from "../../primitives/FitText/FitText";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FeedbackDraftDefinitions } from "./FeedbackDraftDefinitions/FeedbackDraftDefinitions";
import { FeedbackDraftDraftLabel } from "./FeedbackDraftDraftLabel/FeedbackDraftDraftLabel";
import type { getFeedbackStateFromInputAndFrame } from "./getFeedbackStateFromInputAndFrame";
import type { ReactNode } from "react";

type Props = {
  state: ReturnType<typeof getFeedbackStateFromInputAndFrame>;
  accent: string;
  id: string;
};

function useDraftCard(left: number) {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return {
    left,
    top: 220,
    width: 300,
    height: 100,
    radius: scales.corner(tokens.corner.cell),
    stroke: 0.5,
    unsupportedGeometry: tokens.sketch.box.roughness
      ? ("rough-box" as const)
      : undefined,
  };
}

function _getDraftFit({
  roundIndex,
  card,
}: Readonly<{ roundIndex: number; card: ReturnType<typeof useDraftCard> }>) {
  return {
    slotId: `rounds.${roundIndex}.draft`,
    fieldPath: ["rounds", roundIndex, "draft"],
    container: card,
    unsupportedGeometry: card.unsupportedGeometry,
  };
}

function _getRevisedFit({
  roundIndex,
  card,
}: Readonly<{ roundIndex: number; card: ReturnType<typeof useDraftCard> }>) {
  return {
    slotId: `rounds.${roundIndex}.revised`,
    fieldPath: ["rounds", roundIndex, "revised"],
    container: card,
    unsupportedGeometry: card.unsupportedGeometry,
  };
}
/** One draft wipes into its supplied revision while retaining its note. */
export function FeedbackDraft({
  state,
  accent,
  id,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { x, round, revision, roundIndex } = state;
  const card = useDraftCard(x);
  const clipId = `feedback-${encodeURIComponent(id)}`;
  return (
    <g>
      <FeedbackDraftDefinitions {...{ clipId, x, revision }} />
      <StockRect
        data-draft={revision === 1 ? round.revised : round.draft}
        x={card.left}
        y={card.top}
        width={card.width}
        height={card.height}
        rx={card.radius}
        fill={tokens.color.surface}
        stroke={accent}
      />
      <FeedbackDraftDraftLabel
        {...{ clipId, round, x }}
        fit={_getDraftFit({ roundIndex, card })}
      />
      <g clipPath={`url(#${clipId}-revision)`}>
        <FitText
          fit={_getRevisedFit({ roundIndex, card })}
          text={round.revised}
          x={x + 16}
          y={247}
          width={268}
          fontSize={18}
          maxLines={3}
          breakLongWords
          normalizeWhitespace
        />
      </g>
    </g>
  );
}
