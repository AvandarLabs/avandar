import { makeVideoShapeScalesFromSemanticTokens } from "../../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { FeedbackTextGeometry as geometry } from "../FeedbackTextGeometry";
import {
  getFeedbackFinalLabelSlot,
  getFeedbackHeadingAndRoleSlots,
} from "./getFeedbackHeadingAndCaptionSlots";
import {
  getFeedbackNoteSlot,
  getFeedbackRoundDraftSlots,
} from "./getFeedbackRoundSlots";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type {
  FeedbackMetrics,
  FeedbackSlotContext,
} from "./getFeedbackSlotHelpers";

/**
 * Declares every enabled FeedbackRefinement text slot in its fixed or
 * travelling frame for `feedbackRefinementContract` and `FeedbackRefinement`.
 */
export function getFeedbackTextSlots(
  context: Readonly<FeedbackSlotContext>,
): readonly TextSlot[] {
  const scales = makeVideoShapeScalesFromSemanticTokens(context.theme.semantic);
  const metrics: FeedbackMetrics = {
    draftCorner: scales.corner(context.theme.semantic.corner.cell),
    noteCorner: scales.corner(geometry.noteBox.corner),
  };
  return [
    ...getFeedbackHeadingAndRoleSlots(context),
    ...context.input.rounds.flatMap((round, index) => {
      return getFeedbackRoundDraftSlots(context, round, index, metrics);
    }),
    getFeedbackFinalLabelSlot(context),
    ...context.input.rounds.map((round, index) => {
      return getFeedbackNoteSlot(
        context,
        index,
        round.feedback,
        metrics.noteCorner,
      );
    }),
  ];
}
