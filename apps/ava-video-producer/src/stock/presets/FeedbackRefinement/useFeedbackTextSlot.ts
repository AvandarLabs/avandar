import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { CheckedWrappedTextSlotContext } from "../../contracts/stockTextLayout/stockTextLayout.types";

/**
 * Translates an intrinsic FeedbackRefinement slot to its travelling frame
 * origin for `ArtifactHeadingAndGuide`, `ReviewRoleBracket`,
 * `CurrentReviewRoundLabel`, `FeedbackDraftDraftLabel`, `FeedbackDraft`,
 * `FinalArtifactCaption`, and `FeedbackNote`.
 */
export function useFeedbackTextSlot(
  slotId: string,
  offsetX = 0,
  offsetY = 0,
): CheckedWrappedTextSlotContext {
  const slot = useStockWrappedTextSlot(slotId);
  return {
    ...slot,
    x: slot.x + offsetX,
    y: slot.y + offsetY,
    availableBounds: slot.availableBounds
      ? {
          ...slot.availableBounds,
          x: slot.availableBounds.x + offsetX,
          y: slot.availableBounds.y + offsetY,
        }
      : undefined,
  };
}
