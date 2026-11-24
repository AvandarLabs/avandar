import { Motion } from "../../../motion";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ArtifactHeadingAndGuide } from "./ArtifactHeadingAndGuide";
import { CurrentReviewRound } from "./CurrentReviewRound/CurrentReviewRound";
import { FinalArtifactCaption } from "./FinalArtifactCaption";
import { getFeedbackStateFromInputAndFrame } from "./getFeedbackStateFromInputAndFrame";
import { getFeedbackTextSlots } from "./getFeedbackTextSlots/getFeedbackTextSlots";
import { ReviewNotes } from "./ReviewNotes";
import { ReviewRoleBrackets } from "./ReviewRoleBrackets";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./FeedbackRefinement.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & {
  input: Input;
};

/** Frames the whole study takes to fade in. */
const INTRO_FRAMES = 20;

/**
 * Authored feedback travels with a changing draft through sequential reviews.
 */
export function FeedbackRefinement({
  frame,
  input,
  accent,
  id,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getFeedbackTextSlots({
    input,
    theme,
    canvas: { width: 960, height: 600 },
  });
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const state = getFeedbackStateFromInputAndFrame({ frame, input, motion });
  const opacity = Motion.ramp({
    frame,
    at: 12,
    dur: motion.scale(INTRO_FRAMES),
    easing: motion.reveal.easing,
  });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g opacity={opacity}>
        <ArtifactHeadingAndGuide {...{ input, atomic: theme.atomic, tokens }} />
        <ReviewRoleBrackets
          labels={[input.roleLabels.author, input.roleLabels.reviewer]}
          tokens={tokens}
        />
        <CurrentReviewRound {...{ input, accent, id, tokens, state }} />
        <FinalArtifactCaption {...{ frame, input, accent, motion, state }} />
        <ReviewNotes input={input} frame={frame} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
