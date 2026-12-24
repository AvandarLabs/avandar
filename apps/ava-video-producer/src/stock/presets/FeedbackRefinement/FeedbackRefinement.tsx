import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ArtifactHeadingAndGuide } from "./ArtifactHeadingAndGuide";
import { FeedbackDraftCard } from "./FeedbackDraftCard";
import { FinalArtifactCaption } from "./FinalArtifactCaption";
import { getClosingCaptionOpacity } from "./getClosingCaptionOpacity";
import { getFeedbackCardFromSchedule } from "./getFeedbackCardFromSchedule";
import { getFeedbackSchedule } from "./getFeedbackSchedule";
import { ReviewNotes } from "./ReviewNotes";
import { ReviewRoleBrackets } from "./ReviewRoleBrackets";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./FeedbackRefinement.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & {
  input: Input;
};

/** The study fades in from its first cue and stands before the card leaves. */
const INTRO = { cue: 12, frames: 16, mostFrames: 20 };

function useIntroOpacity(frame: number): number {
  const { scale, reveal } = GraphicThemeHooks.useGraphicMotion();
  return getSteadyProgress({
    frame,
    from: INTRO.cue,
    to: INTRO.cue + Math.min(scale(INTRO.frames), INTRO.mostFrames),
    easing: reveal.easing,
  });
}

/**
 * One draft goes out to a reviewer, comes back with a note and changes once
 * it is back, for one round or two.
 */
export function FeedbackRefinement({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { rounds, roleLabels, showRoundLabels, showReviewTrail } = input;
  const schedule = getFeedbackSchedule({ rounds, motion });
  const card = getFeedbackCardFromSchedule({ frame, rounds, schedule, motion });
  return (
    <g opacity={useIntroOpacity(frame)}>
      <ArtifactHeadingAndGuide input={input} atomic={atomic} tokens={tokens} />
      <ReviewRoleBrackets
        labels={[roleLabels.author, roleLabels.reviewer]}
        tokens={tokens}
      />
      <FeedbackDraftCard
        card={card}
        accent={accent}
        roundLabel={showRoundLabels ? rounds[card.roundIndex].label : undefined}
      />
      <FinalArtifactCaption
        text={input.finalLabel}
        opacity={getClosingCaptionOpacity({
          frame,
          hasTrail: showReviewTrail,
          schedule,
          motion,
        })}
        cardX={card.x}
        accent={accent}
      />
      <ReviewNotes {...{ frame, input, schedule, motion }} cardX={card.x} />
    </g>
  );
}
